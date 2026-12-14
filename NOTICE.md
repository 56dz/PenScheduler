# License and third-party notices

## Project and inherited application code

PenScheduler-specific source is made available under GNU GPL version 3 or later (`GPL-3.0-or-later`). The complete GPLv3 text is in LICENSE. Inherited files such as `src/app.js` and `src/base-page.js` retain the original `Copyright (C) 2025 Langning Chen` and GPL-3.0-or-later notices.

Relevant upstream references:

- https://github.com/langningchen/miniapp
- https://github.com/penosext/miniapp/tree/4e6c29215091d6c523f998beb9dd6467587480fe

This repository does not relicense third-party packages. `aiot-vue-cli@1.0.32` and `falcon-ui@2.0.2` declare MIT in their npm metadata; Vue and other transitive packages retain their own licenses. Install them through the lockfile rather than copying `node_modules` into a release.

## Native Bridge is NOT redistributed

The deployed application has used an external AArch64/glibc native module named `libjsapi_bridge.so`. Its precise upstream source and license could not be established from the retained project files. The GPL native example in the historical miniapp project produces a different module and is **not** the corresponding source for this binary.

Consequently:

- No copy of that native library is included in Git history or public release assets.
- Original complete AMR files containing the library and private deployment configuration are not uploaded.
- Historical releases contain recovered, sanitized application source only. Missing native source is explicitly disclosed.
- The default build produces UI bytecode, not a complete installable AMR.
- For local integration only, a maintainer may explicitly supply a legally obtained compatible library via `BRIDGE_SO`. The packer checks the known compatible hash. This input mechanism does not grant redistribution rights or establish GPL compatibility of the resulting combined distribution.

A future fully source-rebuildable native replacement needs separate implementation, license review and device testing. It is not represented as part of the historical versions.

## QuickJS compiler

Use QuickJS 2020-07-05 from https://bellard.org/quickjs/quickjs-2020-07-05.tar.xz . Download SHA-256: `63e9f77a4283cede6b37b75dbbe85cb57edc7dd646367650ac2901d9ef268a99`. QuickJS is distributed under its upstream MIT license by Fabrice Bellard and Charlie Gordon; retain its license if distributing its source or compiled tools. No compiler binary is included here.

The build preparation script records compatibility edits to the existing CLI workflow. These edits are specific to the tested project path and do not claim generic compatibility for all Vue 3 or browser build modes.
