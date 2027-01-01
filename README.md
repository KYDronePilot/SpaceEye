<div align="center">

<img src="docs/img/icon.png" alt="SpaceEye app icon" width="128" height="128">

<h1>SpaceEye</h1>

<p><b>Live Earth from space, on your desktop.</b></p>

<p>
SpaceEye keeps the latest image from a weather satellite on your Mac or Windows desktop,<br>
with a new one every 15 to 20 minutes. Free and open source.
</p>

<p>
<a href="https://apps.apple.com/app/spaceeye-satellite-wallpaper/id1539851747?platform=mac"><img src="docs/img/mas_badge_black.svg" alt="Download on the Mac App Store" height="48"></a>
&nbsp;
<a href="https://www.microsoft.com/store/apps/9NF3WZ8TT6MN?cid=storebadge&ocid=badge"><img src="docs/img/microsoft_store_badge.svg" alt="Download from the Microsoft Store" height="52"></a>
</p>

<p>
Also on <a href="https://apps.apple.com/app/id1539851747?platform=iphone">iPhone</a>, as widgets.
The native Mac and iPhone apps are in <a href="https://github.com/KYDronePilot/SpaceEye-Swift">SpaceEye-Swift</a>.
</p>

<p>
<a href="https://github.com/KYDronePilot/SpaceEye/releases/latest"><img src="docs/img/badges/latest-release.svg" alt="Latest release"></a>
<img src="docs/img/badges/supported-platforms.svg" alt="Platforms: macOS and Windows">
<a href="LICENSE"><img src="docs/img/badges/license.svg" alt="License: MIT"></a>
</p>

<p>
<a href="https://spaceeye.app">Website</a> ·
<a href="#install">Install</a> ·
<a href="#features">Features</a> ·
<a href="#the-satellites">Satellites</a> ·
<a href="https://github.com/KYDronePilot/SpaceEye/releases">Release notes</a> ·
<a href="https://github.com/KYDronePilot/SpaceEye/issues">Report a bug</a>
</p>

<img src="docs/img/screenshots/hero.jpg" alt="A Mac desktop with a live satellite view of the continental US as its wallpaper, and SpaceEye's window open under its menu bar icon, showing a gallery of views to choose from" width="100%">

</div>

## Features

Pick a view, and SpaceEye does the rest. It downloads the newest image from a weather satellite in
geostationary orbit and makes it your wallpaper. Watch storms form, the sun rise over the ocean and
night fall across the continents, almost as they happen.

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/img/screenshots/views.jpg"><img src="docs/img/screenshots/views.jpg" alt="The Tropical Atlantic on a desktop, with the regional views listed in SpaceEye's window"></a>
      <p><b>19 views from 5 satellites</b><br>The whole planet, or the region you live in. A view is picked for your time zone when you first open the app.</p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/img/screenshots/custom-views.jpg"><img src="docs/img/screenshots/custom-views.jpg" alt="A rectangle being dragged over a full disk image of the Earth to make a custom view"></a>
      <p><b>Make your own views</b><br>Crop any full disk view to exactly the part of the Earth you want on your desktop. Keep as many as you like.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/img/screenshots/full-disk.jpg"><img src="docs/img/screenshots/full-disk.jpg" alt="The whole Earth in the middle of a desktop, with a slider in the settings for its size on screen"></a>
      <p><b>The whole planet, sized to fit</b><br>Choose how much of the screen a full disk view fills. On a Mac, it always stays clear of the menu bar and Dock.</p>
    </td>
    <td width="50%" valign="top">
      <a href="docs/img/screenshots/displays.jpg"><img src="docs/img/screenshots/displays.jpg" alt="The settings, with a switch for each connected display"></a>
      <p><b>Every display, every desktop</b><br>Show SpaceEye on all of your displays and desktops, or only on the ones you choose.</p>
    </td>
  </tr>
</table>

And the rest:

- **Sharp on any display.** Images up to 7,200 pixels wide, chosen to suit the resolution of each
  display.
- **Out of your way.** SpaceEye lives in the menu bar on a Mac and in the notification area on
  Windows, and starts when you log in, if you want it to.
- **At home on your system.** The window has the look of macOS on a Mac and of Windows on a PC, in
  light or dark.
- **Always know what you're seeing.** See when each image was taken, and when the next one is due.
- **Backup mode.** When a live image isn't available, one from the same time on an earlier day is
  shown instead.
- **In two languages.** English and Simplified Chinese.
- **Free.** No ads, no accounts and no in-app purchases.

<p align="center">
  <img src="docs/img/screenshots/windows-dark.jpg" alt="SpaceEye's window open above the Windows taskbar, in its dark theme, with a live view of Australia as the wallpaper" width="49%">
  <img src="docs/img/screenshots/windows-light.jpg" alt="The same window in its light theme" width="49%">
</p>
<p align="center"><sub>SpaceEye on Windows, in its dark and its light theme.</sub></p>

## Install

|                         | Mac                                                                                                                                    | Windows                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Store** (recommended) | [Mac App Store](https://apps.apple.com/app/spaceeye-satellite-wallpaper/id1539851747?platform=mac)                                     | [Microsoft Store](https://www.microsoft.com/store/apps/9NF3WZ8TT6MN?cid=storebadge&ocid=badge), no account needed |
| **Download**            | [Latest release](https://github.com/KYDronePilot/SpaceEye/releases/latest): `-arm64.dmg` for Apple silicon, the other `.dmg` for Intel | [Latest release](https://github.com/KYDronePilot/SpaceEye/releases/latest): `.exe`                                |
| **Command line**        | `brew install --cask spaceeye`                                                                                                         | `winget install KYDronePilot.SpaceEye`                                                                            |
| **Needs**               | macOS 13 or later (12 for the App Store)                                                                                               | Windows 10 or later                                                                                               |

All of them update automatically. The Windows installer isn't signed yet, so Windows shows a
warning: [how to continue](https://github.com/KYDronePilot/SpaceEye/wiki/Installing-on-Windows#step-2-dismiss-browser-warnings).

## The satellites

SpaceEye's views come from five weather satellites in geostationary orbit. Each one keeps station
35,786 km above the equator and turns with the Earth, so it always looks down on the same side of
it. New images arrive every 20 minutes from GOES and Himawari, and every 15 from Meteosat.

| Satellite   | Operated by | Over the equator at | Views                                                                                |
| ----------- | ----------- | ------------------- | ------------------------------------------------------------------------------------ |
| GOES-West   | NOAA        | 137.2°W             | Full Disk, US West Coast, Tropical Pacific, Northern Pacific                         |
| GOES-East   | NOAA        | 75.2°W              | Full Disk, Continental US, Tropical Atlantic, Northern and Southern South America    |
| Meteosat-12 | EUMETSAT    | 0°                  | Full Disk, Europe, Northern Africa, Southern Africa                                  |
| Meteosat-9  | EUMETSAT    | 45.5°E              | Full Disk, Middle East & South Asia                                                  |
| Himawari-9  | JMA         | 140.7°E             | Full Disk, Australia, East Asia, Southeast Asia                                      |

A full disk view shows the whole side of the planet that a satellite sees. Any of them can be
cropped into a custom view of your own.

## Questions

<details>
<summary><b>Is SpaceEye really free?</b></summary>

Yes. There are no ads, no accounts and no in-app purchases, and the source code is all here.

</details>

<details>
<summary><b>How often does my wallpaper change?</b></summary>

Every 15 to 20 minutes, depending on the satellite your view comes from. SpaceEye fetches each new
image in the background, so there is nothing for you to do.

</details>

<details>
<summary><b>Why is my wallpaper dark?</b></summary>

You are looking at the night side of the Earth. After sunset the imagery shows clouds in infrared
over the lights of cities, and daylight returns with the sunrise.

</details>

<details>
<summary><b>What happens when a satellite stops sending images?</b></summary>

The view goes into backup mode: it shows an image from the same time on an earlier day until live
images are back.

</details>

<details>
<summary><b>Does it work with more than one display?</b></summary>

Yes. Each display gets an image suited to its resolution, and you can choose which displays and
desktops show SpaceEye.

</details>

<details>
<summary><b>Where is SpaceEye's window?</b></summary>

It opens from the eye icon: in the menu bar on a Mac, or in the notification area on Windows, where
new icons start out behind the `^` arrow.

</details>

<details>
<summary><b>Why didn't version 1 update to version 3?</b></summary>

SpaceEye 3 needs macOS 13 or Windows 10, so versions up to 1.2.1 don't update to it by themselves.
[Install it](#install) over the old version yourself. On Windows 7 and 8,
[1.2.1](https://github.com/KYDronePilot/SpaceEye/releases/tag/v1.2.1) is the last version that
runs.

</details>

## The SpaceEye family

| Repository                                                                             | What it is                                                                                    |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **SpaceEye** (this one)                                                                | The original app, for Mac and Windows, and the home of the project. TypeScript and Electron.  |
| [SpaceEye-Swift](https://github.com/KYDronePilot/SpaceEye-Swift)                       | The native Mac and iPhone apps, which are the SpaceEye on the App Store. Swift and SwiftUI.   |
| [space-eye-mac-node-api](https://github.com/KYDronePilot/space-eye-mac-node-api)       | Native addon that sets the wallpaper of each display on macOS.                                |
| [space-eye-windows-node-api](https://github.com/KYDronePilot/space-eye-windows-node-api) | Native addon that sets the wallpaper of each display on Windows.                            |
| [space-eye-satellite-config](https://github.com/KYDronePilot/space-eye-satellite-config) | The list of satellites and views that the apps download.                                    |
| [space-eye-icons](https://github.com/KYDronePilot/space-eye-icons)                     | The app and menu bar icons.                                                                   |

Found a bug, or have an idea for any of the apps? Please
[open an issue](https://github.com/KYDronePilot/SpaceEye/issues) here.

## Development

### Requirements

- Node.js 26
- Yarn 1.x
- On Windows, the
  [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) with the
  "Desktop development with C++" workload
- On macOS, Xcode 26 or later to package the app (its icon is an Icon Composer document)

[VS Code](https://code.visualstudio.com) is recommended, but not required. The repository includes
its settings and recommended extensions.

### Set up

```bash
git clone https://github.com/KYDronePilot/SpaceEye.git
cd SpaceEye
yarn
yarn run build
```

### Start in dev mode

Opens the Chromium dev tools and watches the renderer's files.

```bash
yarn run start-dev
```

### Package the app

Builds the app and packages it for distribution: DMG and ZIP files for Intel and for Apple Silicon
Macs on macOS, or the installer and the Microsoft Store package on Windows.

```bash
yarn run dist
```

On macOS, this checks the packaged apps afterwards. It starts both, except that an Intel Mac can't
start the Apple Silicon one:

```bash
node scripts/checkMacBuilds.js
```

### Release a version

1. Set the version in `package.json`.
2. Push a tag with the version, such as `v3.0.0`.
3. The [Build workflow](.github/workflows/ci.yaml) packages the apps for macOS and Windows, signs
   and notarizes the Mac ones, checks them, and uploads them to a draft release on GitHub.
4. If signing with SignPath is set up, approve the signing request for the Windows installer there.
   The workflow waits up to four hours for it, then puts the signed installer in the draft.
5. Once the workflow has passed, look over the draft, then publish it. Installed copies update
   themselves from the newest published release.

Signing the Windows installer takes the variable `SIGNPATH_ORGANIZATION_ID` and the secret
`SIGNPATH_API_TOKEN` in the repository's settings. Without the variable, the installer is left
unsigned. To try it out with SignPath's test certificate, start the Build workflow by hand with
"Sign the Windows installer with SignPath's test certificate" ticked: that publishes nothing.

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by
[SignPath Foundation](https://signpath.org).

- **What is signed**: the Windows installer in the
  [releases](https://github.com/KYDronePilot/SpaceEye/releases), from the first release after the
  SignPath Foundation accepts SpaceEye. Versions up to 3.0.2 are not signed. Every signed installer
  is built from this repository by its [Build workflow](.github/workflows/ci.yaml), on GitHub's own
  machines.
- **Committer, reviewer and approver**: [Michael Galliers](https://github.com/KYDronePilot), who
  reviews every change proposed by others, and approves the signing of each release by hand.
- **Privacy policy**: see [Privacy](#privacy).

## Privacy

SpaceEye has no accounts, no ads and no analytics. It connects to the internet to download the
[list of views](https://spaceeye-satellite-configs.s3.us-east-2.amazonaws.com/1.2.0/config.json)
and the satellite images, and, if it wasn't installed from a store, to look for new versions of
itself on GitHub. The only data collected are the server logs of those downloads. For the downloads
from GitHub, see [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

If you choose "Star on GitHub" when SpaceEye asks, and you are signed in to the
[GitHub CLI](https://cli.github.com), SpaceEye has the CLI star this repository from your GitHub
account. It doesn't see your sign-in, and doesn't run the CLI for anything else.

## Acknowledgements

Special thanks to [NOAA STAR](https://www.star.nesdis.noaa.gov/star/index.php) and the
[Regional and Mesoscale Meteorology Branch (RAMMB)](http://rammb.cira.colostate.edu) of NOAA/NESDIS
(located at Colorado State University) for providing the satellite imagery. GOES is operated by
NOAA, Meteosat by EUMETSAT and Himawari by the Japan Meteorological Agency.

Contains modified [EUMETSAT](https://www.eumetsat.int) Meteosat data 2026.

## License

MIT © [Michael Galliers](https://github.com/KYDronePilot)
