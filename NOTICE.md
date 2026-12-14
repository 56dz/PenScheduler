# License and third-party notices

## Project and inherited application code

PenScheduler-specific source is made available under GNU GPL version 3 or later (`GPL-3.0-or-later`). The complete GPLv3 text is in LICENSE. Inherited files such as `src/app.js` and `src/base-page.js` retain the original `Copyright (C) 2025 Langning Chen` and GPL-3.0-or-later notices.

Relevant upstream references:

- https://github.com/langningchen/miniapp
- https://github.com/penosext/miniapp/tree/4e6c29215091d6c523f998beb9dd6467587480fe

This repository does not relicense third-party packages. `aiot-vue-cli@1.0.32` and `falcon-ui@2.0.2` declare MIT in their npm metadata; Vue and other transitive packages retain their own licenses. Install them through the lockfile rather than copying `node_modules` into a release.

## Project native module

`native/penscheduler.c` is new GPL-3.0-or-later project code. It exports only the command job interface used by this application. Background jobs never retain JS values or contexts. It does not copy jqutil, BSON or the old Bridge implementation. Its runtime interface is declared against the official QuickJS 2020-07-05 MIT header, reproduced with the upstream license in `native/vendor/`.

The old `libjsapi_bridge.so` has not been included in repository history or public assets because its precise source and redistribution license are unknown. Historical source-only snapshots still describe that former dependency; the new module is not claimed to reproduce historical AMRs bit for bit.

The target library is built for AArch64 Linux/glibc 2.17 using Zig 0.13.0. It resolves QuickJS and module-loader symbols from the device runtime. It does not bundle a second JavaScript engine or any device system libraries. Static and host tests cannot substitute for actual Falcon ABI verification.

## QuickJS compiler

Use QuickJS 2020-07-05 from https://bellard.org/quickjs/quickjs-2020-07-05.tar.xz . Download SHA-256: `63e9f77a4283cede6b37b75dbbe85cb57edc7dd646367650ac2901d9ef268a99`. QuickJS is distributed under its upstream MIT license by Fabrice Bellard and Charlie Gordon; retain its license if distributing its source or compiled tools. No compiler binary is included here.

The build preparation script records compatibility edits to the existing CLI workflow. These edits are specific to the tested project path and do not claim generic compatibility for all Vue 3 or browser build modes.
