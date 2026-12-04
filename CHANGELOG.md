# Changelog

All notable changes to this package are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the package uses
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-05

The first npm release. It is the code described under "Before the first release" below, plus these
changes.

### Verified

- `bun test`: 44 pass.
- `example/`, Exact `f7788c9e6` (2026-12-04), with no change to the package:
  - iOS: run on an iPhone 12 (iOS 27.2.1), a development build made on Linux. The native sheet
    opened; Waze, not installed, fell back to Apple Maps, which opened directions; the app reported
    "the phone’s maps opened instead".
  - Android (API 35 emulator, x86_64): Google Maps opened in navigation; Waze, not installed, fell
    back to `geo:`.
  - Web: `bun exact.mjs verify`, 7 of 7 Contract tests, `contract verify` with 0 findings.
  - Linux: the host builds and the 7 Contract tests pass headless.
  - macOS and Windows: not built, not run.

### Changed

- README: screenshots from iPhone, Android, the web and Linux, and the verification table for this
  release.
- The example's buttons have 44-point tap areas.

## Before the first release (2026-11-24 to 2026-11-27)

### Fixed

- A refused `openMapLink` send left the app with no result: Exact runs no `then` after a refusal,
  so the opener never reported and the note stayed empty. This happens where no module is bound,
  such as `agent android --headless`. The example and the README's quick start now watch
  `failure(launched)` for the request they sent (`task refused … change(launchRefused)`) and report
  `failed`. Checked under `agent android --headless`: the note reads "Couldn't open a map app."
  where it was missing before.

### Changed

- The example is built and tested against Exact `main` at `e2a98fb3` (was `82be4bdc`). The package
  itself needed no change for it.
- README: a Compatibility table, the verification as a table per host, and Exact's current Android
  `<queries>` allow-list (it now also has the mail and message composers, still no map apps).

### Verified

- `bun test`: 44 pass.
- `example/`, Exact `e2a98fb3` (2026-11-24):
  - Web: `bun exact.mjs verify web` is clean (7 Contract tests, light and dark, two widths,
    accessibility, largest text, reload, relaunch). `contract verify` now completes too.
  - Linux: the host builds and the 7 Contract tests pass.
  - Android (API 35 emulator): Google Maps opened in navigation; Waze, not installed, fell back to
    `geo:`. The agent drove the sheet, light, dark and Arabic.
  - iOS: compiles for the simulator (on Linux). Not run on iOS, macOS or Windows.

### Known issues

- Exact's driven web screenshots still show a right-to-left screen shifted sideways. The served
  page lays out correctly in a browser at 390 px.
- The Contract tests expect the web's links and answers. `test android --headless` (the Linux host
  on Android, without the Kotlin module) passes 2 of 7: the others see Android's app URLs or a
  refused send.
- Exact `e2a98fb3` draws an inset-grouped list on Android as Material list items with no card or
  line between rows (as Exact documents). The example's screens look flatter on Android than they
  did on `82be4bdc`.

### First version (2026-11-24)

The first release. It generalizes the navigator hand-off written for VoltAI's Exact app
(`apps/mobile-exact/packages/exact-map-link`).

### Added

- **`buildLinks(target, options)`** (`exact-map-link/links`, data code). It writes the URLs for a
  route (by drive, walk, bike or transit, from the person's location or a set start), a place, or a
  search. The apps are Yandex Navigator, Yandex Maps, 2GIS, Google Maps, Apple Maps, Waze, Petal
  Maps, OsmAnd, Citymapper and the system's maps (Android's `geo:` chooser, Apple Maps on iOS and
  macOS).
  - Each link carries its attempts for the platform: the app, then the system's maps, then the
    https page.
  - An app is left out when it cannot carry the target or is not offered on the platform.
  - Options: the apps and their order, localized names, the web fallback, Yandex and 2GIS hosts,
    and a Yandex Navigator URL signer.
- **Helpers:** `attemptsFor`, `appSupports`, `listedOn`, `requiredSchemes` (for app.json's
  `open_url.schemes`), `preferredApp`, `openFirst`, and the `MAP_APPS`, `BRAND_NAMES`,
  `ANDROID_PACKAGES` and `APPLE_SCHEMES` tables. Type declarations are in `links.d.ts`.
- **Contract (`exact-map-link/ui`):**
  - `MapLinkOpener` walks a link's attempts with `openURL(url, id)` and reports a `MapLinkResult`.
    On Android it hands the link to the app's `native` action, for the module.
  - `MapLinkSheet` and `MapLinkList` are the picker, with a preferred mark and a "remember" switch.
  - `MapLinkButton` is the hand-off button.
  - Helper functions: `nextMapLinkRequest`, `preferredMapLink`, `preferredMapName`,
    `nativeMapLinkResult` and `openMapLink`'s option writers.
- **Android module** (`openMapLink`): the app's URL limited to each of its packages in turn, then
  `geo:`, then https. It honours the embedder's `leave` hook and only journals under the agent. Both modules
  answer `failed` instead of an error, so the app always hears a result.
- **Linux module** (`openMapLink`): the https page through `xdg-open`, since the Linux host's
  `openURL` has no browser.
- 44 unit tests over every URL format and fallback order. An example app has 7 Contract tests,
  English and Arabic (right to left), and light and dark.

### Changed from VoltAI's version

- App ids are now kebab-case (`yandex-navi`, `google-maps`, …). VoltAI's ids were `yandexnavi`,
  `dgis` and `google`.
- iOS, macOS, Windows and the web ship no native code. They use Exact's `openURL(url, id)` with
  declared schemes, which reports whether a URL opened.
- The native send takes `appUrl`, `appPackage`, `systemUrl` and `webUrl`, and a comma-separated
  package list (OsmAnd has two apps).
- New: places, searches, travel modes, set starts, Apple Maps, Petal Maps, OsmAnd, Citymapper,
  and Windows and Linux.

### Verified

- `bun test`: 44 pass.
- `example/`, Exact `82be4bdc` (2026-11-21):
  - Web: `bun exact.mjs verify` is clean (7 Contract tests, light and dark, two widths,
    accessibility, largest text, reload). The trailing `contract verify` step exits 101 from an
    unrelated compile error in Exact's `contract-difftest` crate.
  - Linux: the host builds and the 7 Contract tests pass.
  - Android (API 35 emulator): an installed app opens and a missing one falls back to `geo:`.
  - iOS: compiles for the simulator. Not run on iOS, macOS or Windows.

### Known issues

- Installed apps cannot be listed: Exact's Android allow-list has no `<queries>` rows for map apps,
  and the package has no Apple module to call `canOpenURL`.
- The Petal Maps links are unverified on a device, and exist for Android only.
- Yandex Navigator may refuse unsigned URLs.
- Exact's driven web screenshots may show a right-to-left screen shifted sideways. The served page
  lays out correctly in a browser at 390 px.
