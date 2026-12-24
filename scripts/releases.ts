// The releases this site documents. Change a tag here, run `deno task sync`, commit the result.
export const RELEASES = {
  rtci: { repo: "https://github.com/rtci-dev/rtci", tag: "v1.3.0" },
  "rtci-host": { repo: "https://github.com/rtci-dev/rtci-host", tag: "v0.10.0" },
  "rtci-ffi": { repo: "https://github.com/rtci-dev/rtci-ffi", tag: "v0.6.0" },
} as const;
