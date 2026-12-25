---
title: Multi-region SFU federation
slug: sfu-federation
lead: Coordinate encrypted multi-region SFU meshes with rtci-sfu::federation's sans-I/O FederationRouter and FederationTopology: health-weighted Dijkstra routing, split-horizon loop prevention, demand-driven cascade legs, active-speaker pinning, and automatic failover.
---

Single-region SFUs work well until participants span continents or rooms exceed a single node's capacity. [`rtci-sfu::federation`](/docs/api/rtci-sfu) provides a pure sans-I/O control- and data-plane federation router (`FederationRouter` + `FederationTopology`) that sits on top of [`rtci-sfu::cascade::CascadeLink`](/docs/api/rtci-sfu) (encrypted SDP-less `DirectApi` inter-SFU links). It requires zero async runtime or socket dependencies—every timer, EWMA decay, and failover decision is driven deterministically by caller-supplied `Instant` timestamps.

## Installation

```toml
[dependencies]
rtci-sfu = "{{rtci.version}}"
```

## Origin, transit, and edge topology

Every regional SFU runs one `FederationRouter` anchored at its `RegionId` (for example, `"us-east"`, `"eu-west"`, `"ap-south"`). Regions exchange track announcements and link telemetry, while media flows strictly along active demand paths:

```text
Publisher (us-east)                  Transit SFU (eu-west)                Subscriber (ap-south)
┌───────────────────┐  80 ms (H)     ┌───────────────────┐  90 ms (H)    ┌───────────────────┐
│ FederationRouter  │◀──────────────▶│ FederationRouter  │◀─────────────▶│ FederationRouter  │
│    ("us-east")    │                │    ("eu-west")    │               │   ("ap-south")    │
└─────────┬─────────┘                └───────────────────┘               └─────────▲─────────┘
          │                                                                        │
          └──────────────────────── 100 ms direct link ────────────────────────────┘
                       (preferred when Healthy; automatic 2-hop failover
                        via eu-west if direct link degrades or times out)
```

Because `FederationRouter` emits pure `FederationAction` values, you pair it with `rtci_sfu::cascade::CascadeLink` (over `RTCPeerConnection::direct_api()` DTLS-SRTP + SCTP) or any encrypted server-to-server transport you already operate.

## Health-weighted Dijkstra routing & hysteresis

`FederationTopology` maintains a directed graph of `RegionLink`s, each carrying a `LinkHealth` state machine (`Healthy` / `Degraded` / `Down`) updated via `report_link_metrics`, `record_heartbeat`, and `poll_timers(now)`:

- **Composite edge cost**: each non-`Down` link is weighted by:

  ```text
  cost = rtt_ms
       + loss_ratio * loss_penalty_ms
       + (load / capacity_weight) * load_penalty_ms
       + hop_penalty_ms
       + (degraded_penalty_ms if Degraded else 0)
  ```

- **Default `HealthConfig` thresholds**:
  - `ewma_alpha = 0.3`
  - `Healthy → Degraded`: EWMA RTT `> 150.0 ms` or EWMA loss `> 0.02` (2%)
  - `Degraded/Down → Healthy`: requires `recovery_probes = 2` consecutive samples within the tighter hysteresis band (`rtt_ms <= 120.0 ms` and `loss_ratio <= 0.01`)
  - Instant `Down`: packet loss `>= 0.25` (25%) or no heartbeat for `down_timeout = 5s`
  - `degraded_penalty_ms = 500.0` so a healthy 2-hop transit path is preferred over a degraded direct link while still keeping the degraded link available as a last-resort fallback.
- **Anti-flap route switching**: `FederationConfig::route_switch_margin_ms` (default `10.0 ms`) prevents oscillation between two equally healthy paths with similar RTTs.

## Demand-driven `0 → 1` / `1 → 0` cascading

Track announcements gossip across the mesh, but **no media crosses an inter-region link until at least one remote subscriber demands it**:

1. **Publish & gossip**: origin calls `announce_local_track(room_id, track_id, kind)` and sends the announcement to `announcement_targets(&hop_path)`; remote regions call `announce_remote_track(track, kind, &hop_path)`. Idle publishers emit zero inter-region packets (`forward_local_packet` returns empty).
2. **`0 → 1` pull**: when the first local subscriber joins in an edge region (`subscribe_local`), `FederationRouter` computes the best upstream `next_hop` and emits `FederationAction::OpenCascadeLeg { next_hop, track }` plus `FederationAction::RequestKeyframe { next_hop, track }` for video tracks.
3. **Deduplication (`1 → N`)**: additional local subscribers on the same edge region increment `local_demand_count` and emit zero extra cascade legs.
4. **Transit chaining**: when an intermediate region receives `handle_downstream_leg_open(downstream, &track)` and has no active upstream leg yet, it opens its own upstream leg toward the origin.
5. **`1 → 0` teardown**: when the last local and downstream subscriber leaves (`unsubscribe_local` / `handle_downstream_leg_close`), the region emits `FederationAction::CloseCascadeLeg`, recursively tearing down idle transit legs all the way back to the origin.

## Loop prevention & keyframe (PLI/FIR) propagation

- **Split-horizon & `HopPath` cycle guard**: every track announcement and `FederationAction::ForwardPacket` carries a `HopPath` (the ordered list of visited `RegionId`s). `handle_remote_packet` verifies split-horizon and rejects any packet whose `HopPath` already contains `local_region`, incrementing `FederationStats::packets_dropped_loop` so forwarding loops are structurally impossible even during transient topology splits.
- **Edge PLI/FIR aggregation**: when an edge opens a new video leg, promotes a paused video leg, or fails over to a new next hop, `FederationRouter` automatically emits `FederationAction::RequestKeyframe { next_hop, track }`. Calling `handle_keyframe_request(&track)` on each upstream hop relays the PLI/FIR hop-by-hop toward the origin publisher (or satisfies it locally at the origin SFU).

## Active-speaker priority pinning

In large multi-region rooms, forwarding every camera to every edge saturates inter-region links. Setting `FederationConfig::max_active_video_legs_per_room = Some(n)` caps concurrent remote **video** legs per room while **always keeping audio uncapped**:

- Feed dominant-speaker updates from `rtci_sfu::speaker::ActiveSpeakerDetector` into `router.update_active_speakers_from_change(room_id, &change, participant_to_tracks)` (or `update_active_speakers`).
- Pinned speakers automatically promote to active video legs (emitting `OpenCascadeLeg` + `RequestKeyframe`) while non-speaker video legs above the cap are paused (`CloseCascadeLeg`).
- Optional `FederationConfig::prewarm_active_speakers = true` keeps active-speaker tracks warm even during brief local subscriber dips.

## Wiring `FederationRouter`

```rust
use std::time::{Duration, Instant};
use bytes::Bytes;
use rtci::rtp_transceiver::rtp_sender::RtpCodecKind;
use rtci_sfu::federation::{
    FederationAction, FederationConfig, FederationRouter, LinkMetricsSample, RegionId,
};

let now = Instant::now();
let us = RegionId::new("us-east");
let eu = RegionId::new("eu-west");
let ap = RegionId::new("ap-south");

let mut cfg = FederationConfig::default();
cfg.max_active_video_legs_per_room = Some(4);

let mut ap_router = FederationRouter::new(ap.clone(), cfg);
ap_router.upsert_bidirectional_link(us.clone(), eu.clone(), 80.0, now);
ap_router.upsert_bidirectional_link(eu.clone(), ap.clone(), 90.0, now);
ap_router.upsert_bidirectional_link(us.clone(), ap.clone(), 100.0, now);

// Register a track announced from us-east and subscribe locally in ap-south:
ap_router.register_remote_track(
    rtci_sfu::federation::FederatedTrackId::new(us.clone(), "standup", "cam-alice"),
    RtpCodecKind::Video,
);

for action in ap_router.subscribe_local("standup", "cam-alice") {
    match action {
        FederationAction::OpenCascadeLeg { next_hop, track } => {
            // Send CascadeControl over CascadeLink to `next_hop`
            send_leg_open(&next_hop, &track);
        }
        FederationAction::RequestKeyframe { next_hop, track } => {
            // Forward PLI over CascadeLink::send_pli
            send_pli(&next_hop, &track);
        }
        FederationAction::CloseCascadeLeg { next_hop, track } => {
            send_leg_close(&next_hop, &track);
        }
        FederationAction::ForwardPacket { next_hop, track, payload, hop_path } => {
            send_media(&next_hop, &track, payload, &hop_path);
        }
        FederationAction::DeliverLocal { track, payload } => {
            deliver_to_local_room(&track, payload);
        }
        FederationAction::RouteChanged { track, old_next_hop, new_next_hop } => {
            log_route_change(&track, old_next_hop.as_ref(), new_next_hop.as_ref());
        }
        _ => {}
    }
}

// Periodically drive link timeouts & automatic failover:
let failover_actions = ap_router.poll_timers(now + Duration::from_secs(6));
// And report link telemetry samples as probes arrive:
let recovery_actions = ap_router.report_link_metrics(
    &ap,
    &us,
    LinkMetricsSample::new(98.0, 0.0, 0.15),
    now + Duration::from_secs(7),
);
let _ = (failover_actions, recovery_actions);
```

## Running `examples/sfu-federation`

Run the self-contained 3-region simulation in [`examples/sfu-federation`](https://github.com/Brainwires/rtci/tree/{{rtci.tag}}/examples/sfu-federation):

```bash
cargo run -p rtci-sfu-federation-example
```

The simulation exercises all five lifecycle phases end-to-end: split-horizon track gossip with zero idle traffic, `0 → 1` subscription & subscriber deduplication, `ActiveSpeakerDetector` pinning under `max_active_video_legs_per_room = Some(2)`, direct-link timeout triggering automatic 2-hop failover via `eu-west` with `RequestKeyframe`, hysteresis-protected recovery back to the direct link, and clean `1 → 0` teardown.

## Zero-downtime node drain, Dynacast, Last-N & full SVC (1.4+ line)

On `master`, `rtci-sfu`'s `Room`, `RoomManager`, and `FederationRouter` add zero-interruption operations and bandwidth-saving routing—formally verified by [`RtciFormal.SfuIsolation`](/docs/formal-verification) (13 Lean 4 theorems):

- **Live node drain**: transition a node or room into `draining` so new joins are rejected/redirected while active calls and cascade legs finish or migrate seamlessly.
- **Dynacast**: automatically pause unused simulcast/SVC publisher layers when zero local or federated subscribers request them, resuming cleanly on the next keyframe.
- **Last-N video cap & full SVC routing**: cap concurrent forwarded video streams per room by active-speaker recency alongside full VP9/AV1 spatial & temporal SVC layer selection.

## Related pages

- [Building an SFU](/docs/sfu) — single-region SFU architecture, WHIP/WHEP, and simulcast/SVC layer switching.
- [`rtci-sfu` API reference](/docs/api/rtci-sfu) — `FederationRouter`, `CascadeLink`, `ActiveSpeakerDetector`, and `ShardSfuHost`.
