# Historical releases

This repository was opened after development of 1.0.8. The history below records recovered material; it does not invent missing binaries or reconstruct a lost final build from a newer version.

| Version | Public release material | Notes |
|---|---|---|
| 1.0.0 | Unavailable | Final source/archive not retained; fragments are not presented as a complete release |
| 1.0.1 | Unavailable | No complete retained source or verified final AMR |
| 1.0.2 | Unavailable | No complete retained source or verified final AMR |
| 1.0.3 | Recovered application source | Recovered extracted directory identifies 1.0.3; final AMR unavailable |
| 1.0.4 | Unavailable | A working candidate differs from the historical final checksum; withdrawn refactor is not published as the release |
| 1.0.5 | Original formal AMR + application source | Taken from retained versioned archive |
| 1.0.6 | Original formal AMR + application source | Taken from retained versioned archive; original archive lacked some build inputs |
| 1.0.7 | Original formal AMR + application source | Detailed-collection revision, not the earlier 1.0.7 candidate |
| 1.0.8 | Original formal AMR + current maintained source | GUI revision with immediate selection, late-reply isolation, red/green result and upload shortcut |

Each recovered version has an independent tag and Release. Versions 1.0.5–1.0.8 include their verified formal AMR, corresponding application source and SHA-256 checksums. Version 1.0.3 remains source-only because its final AMR was not recovered.

The latest application build uses the original accepted Bridge binary and original public service configuration. The library's separate corresponding source has not been recovered; see [NOTICE.md](../NOTICE.md). Default PR and main builds produce a complete AMR without maintainer secret injection. For current support decisions use `main` and [distribution.json](../distribution.json).
