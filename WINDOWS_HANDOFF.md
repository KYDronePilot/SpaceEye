# Handoff: get SpaceEye (Electron 45, Node 26) running on Windows

_Working note written on 2026-12-23 by a Claude Code session on macOS, for a new session on Windows. It is not product documentation; delete it before the branch is merged if it ends up committed._

## The task

SpaceEye was upgraded from Electron 9 to Electron 45 and moved to a Node 26 toolchain. All of that work was done and verified on macOS. **Nothing has been installed, built or run on Windows since the upgrade.** Get this branch installing, running in dev mode and packaging on Windows, and report exactly what worked and what did not.

- Repo: <https://github.com/KYDronePilot/SpaceEye>
- Branch: `electron-45-node-26` at `49d437e` ("Upgrade to Electron 45 and build on Node 26"), one commit on top of `master`. It is pushed; there is no PR. `master` is still Electron 9.
- SpaceEye is a tray app that downloads satellite imagery and sets it as the desktop wallpaper. Main process: `src/main`. React renderer: `src/renderer`. Shared types: `src/shared`.

One blocker is already known (the NodeRT addon, below). Expect the first `yarn install` to fail because of it.

## Prerequisites

- Node.js 26, **x64**. The Windows wallpaper addon ships an x64 binary only, so on an ARM64 machine use x64 Node (the Electron download follows Node's architecture).
- Yarn 1.x (classic). The lockfile is `yarn.lock`.
- Visual Studio Build Tools ("Desktop development with C++") and Python 3 are only needed while the NodeRT addon is still in the dependency tree. It is the only package compiled at install.

## What the upgrade changed

- Electron 9 → 45.6.1 (Node 24.23 and Chromium 156 inside), electron-updater 6, electron-log 5, electron-store 8, electron-better-ipc 2, menubar 9.5.
- webpack 4 → 5 with webpack-dev-server 6, node-sass → sass, TypeScript 5.9, gulp 5 (`gulpfile.ts` runs through ts-node), Jest 30, electron-builder 26.
- `src/main/main.ts`: `contextIsolation: false` is now explicit (the renderer uses Node and Electron APIs directly), and `electronLog.initialize()` was added.
- `gulpfile.ts`: child processes are started as one command string with `shell: true`. Their environment contains only `PATH` (plus `NODE_ENV` for production builds). That restriction predates the upgrade, but suspect it first if a tool fails only when run through gulp.
- `webpack.renderer.dev.config.js`: the dev server now binds to `localhost:2003`. On the Mac that meant IPv6 loopback only, which Electron handled. If the dev window is blank on Windows, check this.
- The `electron` npm package no longer downloads its binary at install. The `electron` CLI fetches it on first run, and `node node_modules/electron/install.js` does it explicitly. `yarn install` deletes `node_modules/electron/dist` whenever it relinks.
- Notarization moved to electron-builder's built-in support (macOS only). Spectron and its boilerplate e2e test were removed.

## Verified on macOS (the Windows equivalents are all untested)

- `yarn install`, `npx tsc --noEmit -p .`, `npx gulp build` and `npx gulp build-ci` pass on Node 26.
- The built app runs on Electron 45: satellite config loads, thumbnails render, selecting a view downloads the image and sets the wallpaper through the native addon, Settings and Quit work.
- Dev server plus hot reload work.
- electron-builder 26 produces a DMG and ZIP, and the packaged app launches.
- The `appxManifestCreated` gulp task (which adds the Store startup task to the APPX manifest) works under gulp 5 against a sample manifest. On Windows it is invoked from `scripts/appxManifestCreated.js` through `node_modules\.bin\gulp.cmd`, which has not been run.

## The known blocker: NodeRT

`@kydronepilot/electron-winstore-auto-launch@3.0.0` is a small TypeScript wrapper (<https://github.com/KYDronePilot/electron-winstore-auto-launch>) around `@nodert-win10-rs3/windows.applicationmodel@0.4.4`. That NodeRT module is generated C++/CX code built with NAN, so unlike everything else here it must be compiled against the exact runtime it loads in. Its sources are only compiled on Windows, which is why macOS installs cleanly.

Where it gets compiled on Windows:

1. By Yarn during install (`node-gyp rebuild`, against Node 26 headers), because the package has a `binding.gyp` and no install script.
2. By `postinstall` (`electron-builder install-app-deps`, against Electron 45 headers).
3. Again at packaging time (`npmRebuild: true` in `electron-builder.yml`).

Why I expect it to fail. This was checked by reading headers on macOS, not by compiling:

- `yarn.lock` resolves the module's `nan@latest` dependency to 2.14.2. Its `Nan::SetAccessor` calls `ObjectTemplate::SetAccessor`, which no longer exists in Electron 45's V8 headers. The NodeRT code calls `Nan::SetAccessor` 104 times.
- Electron 45's headers require C++20, and its `common.gypi` compiles addons with `/std:c++20`. The module is C++/CX (`/ZW`) written against the Windows 10 SDK 10.0.16299 metadata paths.

Not known: whether a current NAN would get it compiling. NodeRT is unmaintained, so I would not spend long on that.

How the app uses it:

- Only in `configureStartOnLogin` in `src/main/main.ts`, and only when `process.windowsStore === true`. The calls are `WindowsStoreAutoLaunch.getStartupTask('SpaceEyeStartup')`, `task.state` compared against `StartupTaskState.disabled / disabledByUser / enabled`, `task.requestEnableAsync(callback)` and `task.disable()`.
- `main.ts` imports the package at the top, so webpack bundles it together with NodeRT's `lib/main.js`, which requires `../build/Release/binding.node`. The main-process bundle therefore fails to build if that binary is missing. `webpack.main.config.js` has a `ContextReplacementPlugin(/@nodert-win10-rs3/)` for the same module.
- Supporting pieces: `build/win_dlls/` (`vccorlib140.dll`, `vcruntime140_1.dll`, the C++/CX runtime) shipped through `win.extraFiles`, and the `@nodert-win10-*` file filters in `electron-builder.yml`.
- Electron 45 has no built-in API for Store startup tasks (`app.setLoginItemSettings` is registry based), so something native is still needed for Store builds.

## Suggested order of work

1. **Reproduce.** Clone, check out the branch, run `yarn install`, and keep the real error output. Confirm or correct the diagnosis above before changing anything.
2. **Unblock locally so the rest can be tested.** One way (untested): `yarn install --ignore-scripts`, then `node node_modules/electron/install.js`, and load the auto-launch package lazily inside the `process.windowsStore` branch with `__non_webpack_require__`, the same pattern `src/main/os_wallpaper_interface/windows/index.ts` uses for the wallpaper addon. webpack then never sees NodeRT. This loses nothing outside Store builds.
3. **Work through the Windows checklist below** and fix what the upgrade broke.
4. **Replace NodeRT properly.** This needs the user's decision (see "Decisions for the user"). The natural shape is an N-API addon with a prebuilt x64 binary, like `space-eye-windows-node-api` (<https://github.com/KYDronePilot/space-eye-windows-node-api>): `node-addon-api`, built with node-gyp, binary copied into `dist/addons` and published, so consumers compile nothing. The WinRT calls needed are `Windows.ApplicationModel.StartupTask.GetAsync(taskId)`, `State`, `RequestEnableAsync()` and `Disable()`. Once nothing needs compiling, `postinstall`, `npmRebuild`, `build/win_dlls`, the `@nodert` filters and the `ContextReplacementPlugin` can all go.
5. **Packaging and CI.** `yarn dist` (`gulp dist`: production build, then `electron-builder` for the NSIS and APPX targets, output in `release/`). The config has `publish: [github]`; a local run should not publish, but if a `GH_TOKEN` is set in the environment, run `npx gulp build-ci` and then `npx electron-builder --win --publish never` instead. Then re-enable `windows-latest` in the matrix in `.github/workflows/ci.yaml`. The comment there explains why it is off, and the workflow already has a Windows MSBuild step and uploads `release/*.exe`.

## Windows checklist

Install and build:

- [ ] `yarn install` succeeds with no flags (this is what CI runs, with `--frozen-lockfile`).
- [ ] `npx tsc --noEmit -p .` passes.
- [ ] `npx gulp build` produces `dist/main.js`, `dist/app.js`, `dist/index.html`, `dist/fonts`, `dist/icons`.
- [ ] `yarn start-dev` starts the dev server, builds the main process and opens the app with DevTools.

Runtime (code is in `src/main/main.ts` unless noted):

- [ ] Tray icon appears, and switches between `windows_toolbar.ico` and `windows_toolbar_light.ico` according to the `SystemUsesLightTheme` registry value (read with `reg.exe`).
- [ ] The window opens next to the tray for each taskbar position (`getWindowsTaskbarLocation`).
- [ ] Windows onboarding pages show, and "Open Icon Settings" opens `ms-settings:taskbar` (`src/renderer/components/onboarding/index.tsx`).
- [ ] `space-eye-windows-node-api` loads under Electron 45 without a rebuild. It is a prebuilt N-API binary, so it should; this is the main thing to confirm.
- [ ] Selecting a view downloads the image and sets the wallpaper on every monitor (`src/main/os_wallpaper_interface/windows/index.ts`). Test fit and fill, and more than one monitor if available.
- [ ] Display added or removed, unlock and resume each trigger an update.
- [ ] Start on login for a normal (non-Store) build toggles through `app.setLoginItemSettings`.
- [ ] Logs are written. Packaged builds should log to `%APPDATA%\space-eye\logs\main.log` as before; dev runs use the `Electron` app name.

Packaging:

- [ ] `yarn dist` builds the NSIS installer, and the installed app runs.
- [ ] `latest.yml` has the same shape and file naming as the one attached to the last GitHub release, so existing installs (electron-updater 4) can still update.
- [ ] APPX builds and the manifest contains the `windows.startupTask` extension with TaskId `SpaceEyeStartup`.
- [ ] Store start-on-login works, or is reported as pending on the NodeRT replacement. The StartupTask API only works with package identity, so testing it means installing a locally built APPX.

## Testing without wrecking the desktop

- **Running the app changes the real wallpaper.** Tell the user before the first run that does. Record the current state first and restore it after the app has quit (while it runs, its heartbeat re-applies its own image every minute). `space-eye-windows-node-api` exposes what you need under `IDesktopWallpaper`: `GetMonitorDevicePathCount()`, `GetMonitorDevicePathAt(index)`, `GetWallpaper(monitorId)`, `GetPosition()`, `SetWallpaper(monitorId, path)`, `SetPosition(position)`. A slideshow or Spotlight background will not be restored by this, so ask first if one is in use.
- **Use a throwaway profile.** `yarn start-dev` uses the default dev profile (`%APPDATA%\Electron`), and an installed SpaceEye uses `%APPDATA%\space-eye`. For tests, launch through a small wrapper so nothing real is touched:

  ```js
  // launcher.js, run from the repo root: node_modules\.bin\electron launcher.js --remote-debugging-port=9333
  const { app } = require('electron')
  const path = require('path')
  app.setPath('userData', path.resolve('.test-profile'))
  require(path.resolve('dist/main.js'))
  ```

- A fresh profile shows onboarding and has no view selected, so nothing touches the wallpaper until a thumbnail is clicked.
- The UI can be driven over the remote debugging port (Chrome DevTools Protocol; Node's built-in `WebSocket` is enough for `Runtime.evaluate` and `Page.captureScreenshot`).
- Do not switch on "Start on Login" in a test run. It registers a real startup entry for the dev binary.

## Known and not worth chasing

- `yarn lint` crashes on `src/main/os_wallpaper_interface/windows/DesktopWallpaperTypes.ts` (ESLint 6 `no-useless-constructor`). The lint stack was deliberately not upgraded: ESLint 6, typescript-eslint 3, Prettier 1.19. Prettier 1.19 cannot parse TypeScript syntax newer than 3.7 (for example `import type`), so avoid it in `src`.
- `yarn test` exits 1 because `src/main/wallpaper_requester.spec.ts` is entirely commented out. Jest itself works.
- A `DEP0169` `url.parse()` deprecation warning at startup comes from axios 0.19, which was deliberately left alone.
- An unhandled rejection about a missing `app-update.yml` appears only in unpackaged or `--dir` builds.

## Decisions for the user

Ask rather than assume:

- How to replace NodeRT: a new major version of `@kydronepilot/electron-winstore-auto-launch`, adding the startup-task calls to `space-eye-windows-node-api`, or shipping without Store start-on-login for now. Both packages publish to npm from CI when a `v*` tag is created, using the user's token.
- Anything outward-facing: pushing, opening a PR, publishing a package, creating tags.
- Whether to test the Store path locally, which needs a self-signed APPX to be sideloaded.

Work on a new branch cut from `electron-45-node-26` and commit there only when the user asks.

## What to report back

For each checklist item: passed, failed (with the actual error), or not attempted and why. Say plainly which results come from running things and which are inferred.
