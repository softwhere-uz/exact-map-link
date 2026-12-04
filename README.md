# exact-map-link

Open a place, a route or a search in the person's maps or navigation app from an
[Expo Exact](https://github.com/expo/exact) app. It supports Yandex Navigator, Yandex Maps, 2GIS,
Google Maps, Apple Maps, Waze, Petal Maps, OsmAnd and Citymapper. When the chosen app does not
open, it falls back to the phone's own maps (Android's `geo:` chooser or Apple Maps) and then to
the target's https page.

- **Links:** `buildLinks()` runs in data code (`app.ts`). It writes each app's URLs for one target
  and the order this platform tries them in. Unit tests check every URL against the provider's
  documented format.
- **Opening:** `MapLinkOpener` is a Contract component. It walks a link's attempts until one opens
  and reports what opened: the app, the system's maps, the web page, or nothing.
- **UI:** `MapLinkSheet` and `MapLinkList` give a ready picker, and `MapLinkButton` a hand-off button
  ("Open with Waze" plus "Another app"). The package writes no words: every label comes from the app.
- **Preferred app:** a root `state … persist` in the app, read back safely with `preferredApp()` and
  `preferredMapLink()`.

It is MIT-licensed and published by [softwhere.uz](https://github.com/softwhere-uz).

## Platforms

| Platform | How it opens | Native code |
|---|---|---|
| Android | The package's Kotlin module: the app's URL limited to its package (`setPackage`), then `geo:`, then https | `android/MapLink.kt` |
| iOS | Exact's `openURL(url, id)`: the app's URL scheme (declared in app.json), then Apple Maps, then https | none |
| macOS | `openURL`: Apple Maps for Apple Maps and the system entry, the https page for the rest | none |
| Web | `openURL`: the https page in a new tab | none |
| Windows | `openURL`: the https page in the default browser | none |
| Linux | The package's Rust module: the https page through `xdg-open`; `failed` where there is none (a kiosk) | `linux/lib.rs` |

Android needs the native module because Exact's `openURL` opens only `http`, `https`, `mailto`
and `tel` there, and it cannot limit an intent to one app. Linux needs one because
the Linux host's `openURL` has no browser and always answers `failed`. On every other host,
Exact's own `openURL` is enough. iOS, macOS and the web also open the custom schemes an app declares in
app.json's `open_url.schemes`.

### Installed-app detection is not possible

The package cannot list only the apps that are installed. Exact has an allow-list for what
an app may declare:

- **Android:** `<queries>` allows only Health Connect, the speech services and the mail and
  message composers (`scripts/android-manifest.mjs`), no map apps. Without a `<queries>` row, `PackageManager` cannot see the map
  apps.
- **iOS:** newer Exact versions take the schemes an app may ask about (`host.ios.queriesSchemes`,
  written as `LSApplicationQueriesSchemes`), but Contract and data code cannot call `canOpenURL`.
  It needs an Apple module, which this package does not have.

So the app passes in the list of apps to offer (`apps`), and the opener tries the chosen one. A
failed launch is how it learns the app is missing, and it then falls back. Opening never needs a
query: Android's `startActivity` throws `ActivityNotFoundException`, and iOS's `open` reports
failure.

## Install

```sh
bun add exact-map-link
```

Then do two things:

1. In app.json, declare the schemes iOS and macOS may open (`requiredSchemes()` lists them).
   Without this, only the https pages open there.

   ```json
   "open_url": { "schemes": ["yandexnavi", "yandexmaps", "dgis", "comgooglemaps", "waze", "citymapper"] }
   ```

2. Android and Linux need nothing more. Their modules ship with the package. On Linux, `xdg-open`
   (xdg-utils) must be installed.

## Quick start

`app.ts` builds the links:

```ts
import { buildLinks } from 'exact-map-link/links';

const sources: Sources = {
  // platform: exactPage().platform; systemName: the app's own words for "the phone's map apps"
  mapLinks: ([lat, lng, label, platform, systemName]): Result<'mapLinks'> =>
    buildLinks({ lat, lng, label }, { platform, names: { system: systemName } }),
};
```

`app.contract` places one opener in the root and offers a button and a sheet:

```contract
use MapLink, MapLinkResult, MapLinkOpener, MapLinkSheet, MapLinkButton, noMapLinkRequest, nextMapLinkRequest, preferredMapLink, preferredMapName, mapAppUrl, mapAppPackage, mapSystemUrl, mapWebUrl, nativeMapLinkResult from "exact-map-link/ui"
use openMapLink, MapLinkOpened from "exact-map-link"

shape Page
  platform: string

routes nav
  home "/"
    pick "/pick"

component App
  resource page = exactPage() as shape Page
  resource links = mapLinks(41.3162, 69.2496, t("park"), page.platform, t("maps.system")) when page.platform != "" as shape MapLink[] else empty()
  state mapApp = "" persist
  state remember = false
  state request = noMapLinkRequest()
  state note = ""
  mutation launched as shape MapLinkOpened then launchedNative
  // A refused send (no module bound) runs no `then`: answer it as failed.
  state sentSeq = 0
  task refused when failure(launched) != none key=sentSeq
    change(launchRefused)
  derive preferredName = preferredMapName(links, mapApp)
  action navigate
    match preferredMapLink(links, mapApp)
      case some(l)
        request = nextMapLinkRequest(request, l)
      case none
        nav = push(nav, "/pick")
  action choose(l: MapLink)
    if remember
      mapApp = l.app
    nav = back(nav)
    request = nextMapLinkRequest(request, l)
  // Android and Linux: the opener asks the app to send to the package's module.
  action native(l: MapLink)
    sentSeq = request.seq
    send launched = openMapLink(app=l.app, appUrl=mapAppUrl(l), appPackage=mapAppPackage(l), systemUrl=mapSystemUrl(l), webUrl=mapWebUrl(l))
  action launchedNative
    opened(nativeMapLinkResult(request, launched))
  action launchRefused
    opened(nativeMapLinkResult(request, none))
  action pickOther
    nav = push(nav, "/pick")
  action setRemember(on: bool)
    remember = on
  action back
    nav = back(nav)
  action opened(r: MapLinkResult)
    note = r.via == "failed" ? t("maps.failed") : ""
  …
  view
    main …
      MapLinkOpener(id="opener", request=request, opened=opened, native=native)
      …
        MapLinkButton(id="go", label=(preferredName == "" ? t("maps.open") : t("maps.with", app=preferredName)), otherLabel=(preferredName == "" ? "" : t("maps.other")), note=note, press=navigate, other=pickOther)
      …
        if e.name == "pick"
          MapLinkSheet(route=e.id, id="picker", title=t("maps.choose"), doneLabel=t("done"), links=links, preferred=mapApp, preferredLabel=t("maps.preferred"), rememberLabel=t("maps.remember"), rememberHint=t("maps.rememberHint"), remember=remember, choose=choose, setRemember=setRemember, close=back)
```

`example/` is a whole app built this way. It covers every target kind and travel mode, the
preferred app, and English and Arabic (right to left).

## Data API (`exact-map-link/links`)

### `buildLinks(target, options?) → MapLink[]`

Returns every listed app's links for one target, in `options.apps` order. An app is left out when:

- its documented links cannot carry the target (`appSupports`), or
- it is not listed on the platform (`listedOn`), or
- the platform has nothing of it to open.

It throws `TypeError` or `RangeError` on bad input: a latitude outside -90..90, a longitude
outside -180..180, a non-finite number, an empty search, an unknown mode or app, or a missing
`names.system`.

**`MapTarget`:**

| Field | Type | Meaning |
|---|---|---|
| `kind` | `'route' \| 'place' \| 'search'` | Defaults to `search` when there is a `query` and no `lat`, else `route` |
| `lat`, `lng` | number | The destination or the place (WGS 84) |
| `label` | string | The place's name, for apps that show one (Yandex Navigator, Apple Maps, Citymapper, `geo:`) |
| `from` | `{lat, lng}` | Route only: a set start. Without it, apps start where the person is. Apps that cannot take a start (Waze) are left out |
| `mode` | `'drive' \| 'walk' \| 'bike' \| 'transit'` | Route only; default `drive`. Apps that cannot route by it are left out |
| `query` | string | Search only: the text |
| `near` | `{lat, lng}` | Search only: the area, for apps that take one (Yandex Maps, Apple Maps, Google on iOS, `geo:`) |

**`BuildOptions`:**

| Option | Default | Meaning |
|---|---|---|
| `apps` | `MAP_APPS` | Which apps to offer, in which order |
| `names` | `BRAND_NAMES` | Display names, merged over the brand names. `system` has no brand: give it a name whenever it is listed |
| `platform` | `'web'` | `exactPage().platform`. Decides `attempts` and which apps are listed |
| `webFallback` | `'google-maps'` | The page `system` opens where there is no system map app. Any app with a web page |
| `systemFallback` | `true` | On a phone, try the system's maps before the web page when the chosen app does not open |
| `yandexHost` | `'yandex.ru'` | Yandex's web host (`yandex.uz`, `yandex.com.tr`, …) |
| `dgisHost` | `'2gis.ru'` | 2GIS's web host (`2gis.uz`, `2gis.kz`, `2gis.ae`, …) |
| `signYandexNavi` | none | `(url) => signedUrl`. Yandex asks apps to sign Navigator URLs (`client`, `signature`) with a key it issues. Synchronous; see "Limits" |

**`MapLink`** (crosses to Contract as the `MapLink` shape):

| Field | Meaning |
|---|---|
| `app` | The `MapAppId` |
| `name` | Display name |
| `androidUrl`, `androidPackage` | The app's URL on Android, and its packages (comma-separated, tried in order) |
| `appleUrl` | The app's URL scheme on iOS (or its universal https link) |
| `geoUrl` | The `geo:` URL for the same target (Android's chooser) |
| `appleMapsUrl` | Apple Maps for the same target (the system's maps on iOS and macOS) |
| `webUrl` | The https page |
| `attempts` | `MapAttempt[]` (`{via: 'app'\|'system'\|'web', url, androidPackage}`), in the order this platform tries them |

### Other exports

| Export | What it does |
|---|---|
| `MAP_APPS` | Every app id, in the default order: `yandex-navi`, `yandex-maps`, `2gis`, `google-maps`, `apple-maps`, `waze`, `petal-maps`, `osmand`, `citymapper`, `system` |
| `BRAND_NAMES`, `ANDROID_PACKAGES`, `APPLE_SCHEMES` | Each app's brand name, Android packages and iOS URL scheme |
| `attemptsFor(link, platform, systemFallback?)` | The attempt order for a platform (see below) |
| `appSupports(app, target)` | Whether an app's links can carry a target |
| `listedOn(app, platform)` | Whether an app is offered on a platform |
| `requiredSchemes(apps?)` | The schemes to declare in app.json's `open_url.schemes` |
| `preferredApp(stored, links)` | The stored app while it is still listed, else `''` (ask each time) |
| `openFirst(attempts, launch)` | The opener's loop with your own launcher: `{via, url}` of the first that opened, or `{via: 'failed', url: ''}`. Useful in tests and other runtimes |
| `normalizeTarget`, `geoUrl`, `coord`, `isMapApp` | The validation and formatting the builders use |

### Fallback order (`attemptsFor`)

| Platform | 1 | 2 | 3 |
|---|---|---|---|
| Android | The app's URL with `setPackage` (each package in turn) | `geo:` with no package: Android's chooser | The https page |
| iOS | The app's URL scheme | Apple Maps (not for an app with no iOS link) | The https page |
| macOS | Apple Maps (Apple Maps and system only) | The https page | |
| Web, Windows, Linux | The https page | | |

`system` skips step 1. `systemFallback: false` skips step 2 for the other apps. An attempt is
never repeated.

### Which apps are listed

| App | Android | iOS | macOS | Web | Windows, Linux |
|---|---|---|---|---|---|
| Yandex Navigator | yes | yes | – | – | – |
| Apple Maps | – | yes | yes | yes | – |
| System maps | yes (`geo:`) | yes (Apple Maps) | yes (Apple Maps) | – | – |
| Every other app | yes | yes | yes (web page) | yes | yes |

Each app also needs to support the target:

| App | drive | walk | bike | transit | start (`from`) | place | search |
|---|---|---|---|---|---|---|---|
| Yandex Navigator | yes | | | | yes | yes | yes |
| Yandex Maps | yes | yes | yes | yes | yes | yes | yes |
| 2GIS | yes | yes | yes | yes | yes | yes | yes |
| Google Maps | yes | yes | yes | yes | yes | yes | yes |
| Apple Maps | yes | yes | yes | yes | yes | yes | yes |
| Waze | yes | | | | | yes | yes |
| Petal Maps | yes | yes | yes | yes | yes | yes | yes |
| OsmAnd | yes | yes | yes | yes | yes | yes | |
| Citymapper | | yes | yes | yes | yes | yes | |
| System maps | yes | yes | yes | yes | yes | yes | yes |

## URL formats

Coordinates are written with six decimals and a point, whatever the locale. Text is
percent-encoded.

| App | Route | Place | Search | Source |
|---|---|---|---|---|
| Yandex Navigator | `yandexnavi://build_route_on_map?lat_from=&lon_from=&lat_to=&lon_to=` | `yandexnavi://show_point_on_map?lat=&lon=&zoom=16&no-balloon=&desc=` | `yandexnavi://map_search?text=` | Yandex Navigator URL parameters |
| Yandex Maps | `yandexmaps://maps.yandex.ru/?rtext=lat,lon~lat,lon&rtt=auto\|pd\|bc\|mt` and `https://yandex.ru/maps/?…` | `?pt=lon,lat&z=16&l=map` | `?text=` (with `ll=lon,lat&z=14` near a point) | yandex.com/dev/yandex-apps-launch-maps |
| 2GIS | `dgis://2gis.ru/directions/tab/car\|pedestrian\|bicycle\|bus/points/[lon,lat]%7Clon,lat` and `https://2gis.ru/…` | `…/geo/lon,lat` | `…/search/<text>` | help.2gis.com, deep links for developers |
| Google Maps | Android `google.navigation:q=lat,lng&mode=d\|w\|b` (no start and no transit), else `https://www.google.com/maps/dir/?api=1&origin=&destination=&travelmode=`; iOS `comgooglemaps://?saddr=&daddr=&directionsmode=` | `…/maps/search/?api=1&query=lat,lng`; Android `geo:`; iOS `comgooglemaps://?q=&center=&zoom=` | `…/maps/search/?api=1&query=`; Android `geo:0,0?q=` | Google Maps URLs, Android intents, iOS URL scheme |
| Apple Maps | `https://maps.apple.com/?saddr=&daddr=&dirflg=d\|w\|c\|r` | `?ll=&z=16&q=<label>` | `?q=&sll=` | Apple Map Links |
| Waze | `https://waze.com/ul?ll=lat,lng&navigate=yes` (iOS: `waze://?…`) | `?ll=&z=16` | `?q=` | Waze deep links |
| Petal Maps | Android `petalmaps://route?saddr=&daddr=&type=drive\|walk\|bicycle\|bus`, else `https://www.petalmaps.com/routes/?…` | `petalmaps://poidetail?marker=lat,lng&z=16`, `…/place/?…` | `petalmaps://textSearch?text=`, `…/search/?q=` | Huawei Map Kit, Petal Maps Intents |
| OsmAnd | `https://osmand.net/map/navigate/?start=&end=&profile=car\|pedestrian\|bicycle\|public_transport` | `https://osmand.net/map/?pin=lat,lon#16/lat/lon` | – | OsmAnd 5.3's link handlers (`IntentHelper`, `DeepLinkParser`) |
| Citymapper | `citymapper://directions?endcoord=&endname=&startcoord=` and `https://citymapper.com/directions?…` | The same, with no start | – | Citymapper, launch for directions |
| System (Android) | `geo:lat,lng?q=lat,lng(<label>)` | The same | `geo:0,0?q=<text>` (or `geo:lat,lng?q=` near a point) | Android common intents |

Android packages: `ru.yandex.yandexnavi`, `ru.yandex.yandexmaps`, `ru.dublgis.dgismobile`,
`com.google.android.apps.maps`, `com.waze`, `com.huawei.maps.app`, `net.osmand.plus` then
`net.osmand`, and `com.citymapper.app.release`.

## Contract API (`exact-map-link/ui`)

### Shapes

| Shape | Fields |
|---|---|
| `MapLink` | As in the data API |
| `MapAttempt` | `via`, `url`, `androidPackage` |
| `MapLinkRequest` | `seq: number`, `link: MapLink`. A new `seq` opens `link` |
| `MapLinkResult` | `seq`, `app`, `via` (`app`, `system`, `web` or `failed`), `url` (`""` when it failed) |

### Functions

| Function | What it does |
|---|---|
| `noMapLinkRequest()` | The opener's first request (nothing to open) |
| `nextMapLinkRequest(last, link)` | The next request: opens `link` |
| `preferredMapLink(links, app)` | `option<MapLink>`: the preferred app's link, or none |
| `preferredMapName(links, app)` | The preferred app's name, or `""` |
| `emptyMapLink()` | A blank `MapLink` |
| `mapAppUrl(l)`, `mapAppPackage(l)`, `mapSystemUrl(l)`, `mapWebUrl(l)` | `openMapLink`'s options for a link |
| `nativeMapLinkResult(request, answer)` | `openMapLink`'s answer as a `MapLinkResult` (none, before any answer, reads as `failed`) |

### `MapLinkOpener`

It draws nothing (one hidden input). Place one in the root, where it stays mounted, so a sheet
can close while the opener still holds the request.

| Prop | Type | Meaning |
|---|---|---|
| `id` | string | Its id. The hidden input is `<id>-answer` and its test id is `id` |
| `request` | `MapLinkRequest` | A new `seq` starts an open, one timer tick after it changes (`clock +1` in a test) |
| `opened` | action | Hears one `MapLinkResult` per request |
| `native` | action | Android and Linux: hears the `MapLink` to send to `openMapLink` (see below) |

On the other hosts it calls `openURL(url, "<id>-answer")` for each attempt in turn. Exact answers
`opened` when the system took the URL and `failed` when nothing could open it. The web answers
`opened` for any URL it hands the browser, so a web page always opens there.

### `MapLinkSheet` and `MapLinkList`

`MapLinkSheet` is the picker as a sheet. Draw it for a route of the app's
(`navigationPresentation="modal"`, sized to fit). `MapLinkList` is the same list without the sheet
and header, for a screen or popover of the app's own.

| Prop | Type | Meaning |
|---|---|---|
| `route` | number | Sheet only: the route entry's id (`e.id`) |
| `id` | string | Sheet: its id. `<id>-title`, `<id>-done` and `<id>-body` (the list) are inside. List: the list's id |
| `title`, `doneLabel` | string | Sheet only: the heading and the close button's words |
| `links` | `MapLink[]` | The apps to offer, in order. Each row is a button named by `name`, with id `<list id>-<app>` |
| `preferred` | string | The preferred app's id. Its row shows a checkmark and is named "`name`, `preferredLabel`" |
| `preferredLabel` | string | The word for that mark ("preferred"). `""` names the row by `name` alone |
| `rememberLabel`, `rememberHint` | string | The switch ("Always use this app") and the footer under it. `rememberLabel` `""` hides the section |
| `remember` | bool | The switch's state |
| `choose` | action | Hears the chosen `MapLink` |
| `setRemember` | action | Hears the switch's new value |
| `close` | action | Sheet only: Done and the platform's dismissal |

### `MapLinkButton`

| Prop | Type | Meaning |
|---|---|---|
| `id` | string | `<id>-go`, `<id>-other` and `<id>-note` are inside |
| `label` | string | The main button: the platform's prominent button with a location symbol |
| `otherLabel` | string | A second, plain button ("Another app"). `""` hides it |
| `note` | string | Text read out as a status (`role="status"`), such as what opened. `""` hides it |
| `press`, `other` | action | The two buttons |

### Native send (`exact-map-link`, Android and Linux)

`openMapLink(app, appUrl, appPackage, systemUrl, webUrl)` answers
`MapLinkOpened {via: app|system|web|failed, url}`. Every other platform answers
`NotSupportedError`, since the opener uses `openURL` there.

Exact lets a package's component ask only its own package's sources, not send to a native
module. That is why the opener hands the link to the app's `native` action, and the app writes
the `send` (two actions; see the quick start). Under Exact's agent nothing launches: the module
journals the first attempt (scheme and package, never the place) and answers it as opened. The
embedder's `leave` hook may refuse, which answers `failed`. On Android and Linux every outcome is an
answer, never an error, because Exact does not run a mutation's `then` after an error.

A send can still be refused when no module is bound: a host the package has no module for, or
`agent android --headless`, which runs the Linux host on Android without the Kotlin module. The
send then answers `NotSupportedError` and its `then` does not run. The quick start's `refused`
task watches `failure(launched)` for the request it sent and hands the opener a `failed` result,
so the app always hears one.

## Accessibility, appearance and language

- The package has no words of its own. Titles, buttons, the switch, the hint, the preferred mark
  and the `system` entry's name all come from the app, so each can be translated. Brand names
  default to their makers' spelling and can be overridden with `names`.
- Rows are buttons named by the app's name, plus the preferred mark when there is one. The
  checkmark is hidden from assistive tech, since the name already says it. The switch is named by
  `rememberLabel`. The note is a live `status`. `MapLinkButton`'s buttons are at
  least 44 points tall; the rows, the switch and Done take the platform's sizes.
- Colours are the platform's roles and controls are the platform's own (inset-grouped list,
  prominent button, switch), so light and dark mode, high contrast and the accent colour follow
  the system.
- Layout uses only logical sides (start and end) and flex rows, so it mirrors right to left. The
  example's Arabic mode shows this.
- The package adds no motion of its own: the sheet's presentation is the platform's, and it
  follows reduced motion.

## Screenshots

| iPhone 12: the sheet | iPhone: Waze missing, Apple Maps opened | Android: the sheet | Android: Waze missing, `geo:` opened |
| --- | --- | --- | --- |
| <img src="docs/screenshots/ios-sheet.png" width="200"> | <img src="docs/screenshots/ios-fallback-note.png" width="200"> | <img src="docs/screenshots/android-sheet.png" width="200"> | <img src="docs/screenshots/android-fallback-note.png" width="200"> |

| Web | Linux |
| --- | --- |
| <img src="docs/screenshots/web-sheet.png" width="200"> | <img src="docs/screenshots/linux-sheet.png" width="200"> |

## Verification

What was run for 0.1.0, with the example on Exact `f7788c9e6` (`expo/exact` main, 2026-12-04):

| Host | Status |
| --- | --- |
| Data code | `bun test`: 44 unit tests over every app's route, place and search URLs, each platform's fallback order, and input validation. |
| iOS | **Run on an iPhone 12 (iOS 27.2.1)**: a development build made on Linux, driven through XCUITest. The native sheet opened from "Open in maps". Waze, not installed, fell back to Apple Maps, which opened directions to the target, and the app then said "Waze: the phone’s maps opened instead." |
| Android | **Run on an API 35 emulator (x86_64)** with Google Maps installed, without the agent: Google Maps opened in navigation (`google.navigation:` limited to its package), and Waze, not installed, fell back to the `geo:` chooser (here Google Maps). The module's log and the app's note both said so. |
| Web | `bun exact.mjs verify`: the 7 Contract tests pass (links per platform, modes, the opener, the sheet, remembering, Arabic), light and dark at two widths, the accessibility tree, the largest text size, reload, relaunch and `contract verify` (0 findings). Its look check reports 6 findings at 390 px, all for the example's buttons scrolled under its own header at the end of two tests (a covered tap area and a 3 px overlap with the title), none in the package's components. |
| Linux | The host builds and the same 7 Contract tests pass headless; the sheet was drawn and looked at in a screenshot. `xdg-open` itself was not run on a desktop session. |
| macOS, Windows | No native code in this package. Not built, not run. |

The Contract tests expect the web's and Linux's links and answers (https pages, `web`), so they
are run on those hosts. On Android and iOS the links are the apps' own URLs.

## Compatibility

| exact-map-link | Exact |
| --- | --- |
| 0.1.0 | Built and tested against `expo/exact` main at `f7788c9e6` (December 2026). Written on `82be4bdc`; the moves to `e2a98fb3` and `f7788c9e6` needed no change to the package. |

Exact has no releases yet, so the package names the commit it was tested on.

## Limits

- **Installed apps:** they cannot be listed (see above). Offer the apps your audience uses through
  `apps`.
- **Yandex Navigator signing:** Yandex documents that Navigator wants URLs signed with an access key
  it issues (`client`, `signature`). From version 2.40, after five unsigned launches in 24 hours
  on one device, it opens its web page instead. Pass
  `signYandexNavi`, or offer Yandex Maps instead. The hook is synchronous, so it cannot call your
  server itself: build the links once, have your server sign `androidUrl` (it is the same as
  `appleUrl`), then build again with a hook that returns the signed URL. Never ship the key.
- **Petal Maps:** Huawei documents its links for Android only, so iOS opens the web page. The formats
  were not run on a Huawei device.
- **OsmAnd:** the apps open route links from version 5.3 (April 2026). On iOS its link is https, so it
  reports `app` even when the page opened in the browser because OsmAnd is missing.
- **Citymapper:** its links take no travel mode, so walk, bike and transit open the same directions.
- **Yandex Maps:** the cycling mode (`rtt=bc`) is documented for the web page only.
- **Apple Maps cycling:** `dirflg=c` is honoured from iOS 18.4. Older versions fall back to their
  default mode.
- **Web:** the browser does not say whether a page opened, so the web always reports `web`.
- **Desktop:** Yandex Navigator is not listed off phones. Its page would only repeat Yandex Maps.

## License

MIT © softwhere.uz
