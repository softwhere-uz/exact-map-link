// exact-map-link: the links that hand a place, a route or a search to a maps or navigation app, and
// the order each platform tries them in. This file is data code (an app's app.ts imports it as
// `exact-map-link/links`) and pure, so every URL is unit-tested against the providers' documented
// formats (test/links.test.ts). Opening is the Contract side's (`MapLinkOpener` in ui.contract):
// it walks a link's `attempts` until one opens.
//
// No installed-app detection: Exact's Android manifest allow-list has no `<queries>` rows for map
// apps, and data code cannot call iOS's `canOpenURL`, so an app is tried and
// a failed launch is how the opener learns it is missing.

/** Every app this package can hand a target to, in the default picker order. */
export const MAP_APPS = [
  'yandex-navi',
  'yandex-maps',
  '2gis',
  'google-maps',
  'apple-maps',
  'waze',
  'petal-maps',
  'osmand',
  'citymapper',
  'system',
] as const;

export type MapAppId = (typeof MAP_APPS)[number];

/** The apps' own names. Brand names are not translated by their makers, so these are only the
 * default; pass `names` to `buildLinks` for a localized one (`Яндекс Навигатор`). `system` (the
 * phone's own choice of map app) has no brand: the app must name it. */
export const BRAND_NAMES: Readonly<Record<Exclude<MapAppId, 'system'>, string>> = {
  'yandex-navi': 'Yandex Navigator',
  'yandex-maps': 'Yandex Maps',
  '2gis': '2GIS',
  'google-maps': 'Google Maps',
  'apple-maps': 'Apple Maps',
  waze: 'Waze',
  'petal-maps': 'Petal Maps',
  osmand: 'OsmAnd',
  citymapper: 'Citymapper',
};

/** Android packages, tried in order with `Intent.setPackage`. */
export const ANDROID_PACKAGES: Readonly<Record<MapAppId, readonly string[]>> = {
  'yandex-navi': ['ru.yandex.yandexnavi'],
  'yandex-maps': ['ru.yandex.yandexmaps'],
  '2gis': ['ru.dublgis.dgismobile'],
  'google-maps': ['com.google.android.apps.maps'],
  'apple-maps': [],
  waze: ['com.waze'],
  'petal-maps': ['com.huawei.maps.app'],
  osmand: ['net.osmand.plus', 'net.osmand'],
  citymapper: ['com.citymapper.app.release'],
  system: [],
};

/** The custom URL schemes `buildLinks` writes for iOS and macOS. Exact's `openURL` opens only
 * http, https, mailto and tel unless app.json declares the scheme (`open_url.schemes`). */
export const APPLE_SCHEMES: Readonly<Record<MapAppId, string>> = {
  'yandex-navi': 'yandexnavi',
  'yandex-maps': 'yandexmaps',
  '2gis': 'dgis',
  'google-maps': 'comgooglemaps',
  'apple-maps': '',
  waze: 'waze',
  'petal-maps': '',
  osmand: '',
  citymapper: 'citymapper',
  system: '',
};

export type TravelMode = 'drive' | 'walk' | 'bike' | 'transit';
export type TargetKind = 'route' | 'place' | 'search';
/** `exactPage().platform`'s values. Anything else is treated as a desktop with a browser. */
export type MapPlatform = 'android' | 'ios' | 'macos' | 'web' | 'linux' | 'windows' | (string & {});
export type MapVia = 'app' | 'system' | 'web';

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * What to open. `kind` defaults to `search` when there is a `query` and no `lat`, else `route`.
 * - route: directions to `lat,lng`, from `from` (else the person's location) by `mode` (default `drive`)
 * - place: `lat,lng` shown with `label`
 * - search: `query`, near `near` where the app takes an area
 */
export interface MapTarget {
  kind?: TargetKind;
  lat?: number;
  lng?: number;
  /** The place's name, for apps that show one. */
  label?: string;
  from?: LatLng;
  mode?: TravelMode;
  query?: string;
  near?: LatLng;
}

export interface BuildOptions {
  /** Which apps, in which order (default `MAP_APPS`). Unknown ids throw. */
  apps?: readonly MapAppId[];
  /** Display names, merged over `BRAND_NAMES`. `system` needs one whenever it is listed. */
  names?: Partial<Record<MapAppId, string>>;
  /** `exactPage().platform`; decides `attempts` and which apps are listed (default `web`). */
  platform?: MapPlatform;
  /** The web page `system` opens where there is no system map app (default `google-maps`). */
  webFallback?: Exclude<MapAppId, 'system' | 'yandex-navi'>;
  /** On a phone, try the system's maps (Android's `geo:` chooser, Apple Maps) before the web page
   * when the chosen app does not open (default true). */
  systemFallback?: boolean;
  /** Yandex's web host (default `yandex.ru`; `yandex.uz`, `yandex.com.tr`, …). */
  yandexHost?: string;
  /** 2GIS's web host (default `2gis.ru`; `2gis.uz`, `2gis.kz`, `2gis.ae`, …). */
  dgisHost?: string;
  /** Yandex Navigator asks apps to sign the URLs they send it (`client` and `signature`, an RSA
   * signature made with your key on your server). Given, it receives each Navigator URL and
   * returns the signed one, synchronously: sign ahead of time (README, "Limits"). */
  signYandexNavi?: (url: string) => string;
}

export interface MapAttempt {
  via: MapVia;
  url: string;
  /** Android: the packages the intent is limited to, comma-separated; "" for any app. */
  androidPackage: string;
}

/** One app's links for one target, and the order this platform tries them in. Every field is a
 * string or a list, so it crosses to Contract as `MapLink` (ui.contract). */
export interface MapLink {
  app: MapAppId;
  name: string;
  /** Android: the app's own URL, sent with `setPackage`; "" when it has none. */
  androidUrl: string;
  androidPackage: string;
  /** iOS: the app's own URL scheme (or Apple Maps' https link); "" when it has none. */
  appleUrl: string;
  /** Android's `geo:` URL: the chooser of every installed map app. */
  geoUrl: string;
  /** Apple Maps for the same target: the system's maps on iOS and macOS. */
  appleMapsUrl: string;
  /** The target's https page, the last resort everywhere and the only link on a desktop. */
  webUrl: string;
  attempts: MapAttempt[];
}

/** Turn-by-turn on a phone needs a native app: these are listed only on Android and iOS. */
const PHONE_ONLY: ReadonlySet<MapAppId> = new Set(['yandex-navi']);

const MODES: readonly TravelMode[] = ['drive', 'walk', 'bike', 'transit'];

/** What each app's documented links can carry. A target an app cannot take leaves it out. */
const SUPPORT: Readonly<Record<MapAppId, { modes: readonly TravelMode[]; place: boolean; search: boolean; origin: boolean }>> = {
  'yandex-navi': { modes: ['drive'], place: true, search: true, origin: true },
  'yandex-maps': { modes: ['drive', 'walk', 'bike', 'transit'], place: true, search: true, origin: true },
  '2gis': { modes: ['drive', 'walk', 'bike', 'transit'], place: true, search: true, origin: true },
  'google-maps': { modes: ['drive', 'walk', 'bike', 'transit'], place: true, search: true, origin: true },
  'apple-maps': { modes: ['drive', 'walk', 'bike', 'transit'], place: true, search: true, origin: true },
  waze: { modes: ['drive'], place: true, search: true, origin: false },
  'petal-maps': { modes: ['drive', 'walk', 'bike', 'transit'], place: true, search: true, origin: true },
  osmand: { modes: ['drive', 'walk', 'bike', 'transit'], place: true, search: false, origin: true },
  citymapper: { modes: ['walk', 'bike', 'transit'], place: true, search: false, origin: true },
  system: { modes: ['drive', 'walk', 'bike', 'transit'], place: true, search: true, origin: true },
};

export function isMapApp(value: unknown): value is MapAppId {
  return typeof value === 'string' && (MAP_APPS as readonly string[]).includes(value);
}

/** Locale-free fixed decimals: a comma-decimal locale never writes "41,3". */
export function coord(n: number): string {
  return (Math.round(n * 1e6) / 1e6).toFixed(6);
}

const enc = encodeURIComponent;

interface Normal {
  kind: TargetKind;
  la: string;
  lo: string;
  label: string;
  from?: { la: string; lo: string };
  mode: TravelMode;
  query: string;
  near?: { la: string; lo: string };
}

function point(name: string, p: LatLng | undefined): { la: string; lo: string } | undefined {
  if (p === undefined) return undefined;
  if (typeof p !== 'object' || p === null) throw new TypeError(`${name} must be {lat, lng}`);
  checkLatLng(name, p.lat, p.lng);
  return { la: coord(p.lat), lo: coord(p.lng) };
}

function checkLatLng(name: string, lat: unknown, lng: unknown): void {
  if (typeof lat !== 'number' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new RangeError(`${name}.lat must be a number from -90 to 90`);
  }
  if (typeof lng !== 'number' || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new RangeError(`${name}.lng must be a number from -180 to 180`);
  }
}

/** Validates a target and settles its kind and mode. Throws TypeError/RangeError on bad input. */
export function normalizeTarget(t: MapTarget): Normal {
  if (typeof t !== 'object' || t === null) throw new TypeError('target must be an object');
  const query = typeof t.query === 'string' ? t.query.trim() : '';
  const kind: TargetKind = t.kind ?? (query !== '' && t.lat === undefined ? 'search' : 'route');
  if (kind !== 'route' && kind !== 'place' && kind !== 'search') throw new TypeError(`unknown kind ${String(kind)}`);
  const mode = t.mode ?? 'drive';
  if (!MODES.includes(mode)) throw new TypeError(`unknown mode ${String(mode)}`);
  const label = typeof t.label === 'string' ? t.label.trim() : '';
  if (kind === 'search') {
    if (query === '') throw new TypeError('a search needs a query');
    return { kind, la: '', lo: '', label, mode, query, near: point('near', t.near) };
  }
  checkLatLng('target', t.lat, t.lng);
  return { kind, la: coord(t.lat as number), lo: coord(t.lng as number), label, from: kind === 'route' ? point('from', t.from) : undefined, mode, query: '' };
}

/** Whether an app's links can carry this target (its kind, its mode, a set start). */
export function appSupports(app: MapAppId, target: MapTarget): boolean {
  const n = normalizeTarget(target);
  const s = SUPPORT[app];
  if (n.kind === 'search') return s.search;
  if (n.kind === 'place') return s.place;
  return s.modes.includes(n.mode) && (n.from === undefined || s.origin);
}

/** `geo:` (RFC 5870 as Android reads it): a pin with a label, or a search. The label's parentheses
 * would end it early, so they go. */
export function geoUrl(n: Normal): string {
  if (n.kind === 'search') {
    const at = n.near ? `${n.near.la},${n.near.lo}` : '0,0';
    return `geo:${at}?q=${enc(n.query)}`;
  }
  const name = n.label.replace(/[()]/g, ' ').trim();
  const q = `${n.la},${n.lo}`;
  return name === '' ? `geo:${q}?q=${q}` : `geo:${q}?q=${q}(${enc(name)})`;
}

interface Urls {
  android: string;
  apple: string;
  web: string;
}

const YANDEX_RTT: Record<TravelMode, string> = { drive: 'auto', walk: 'pd', bike: 'bc', transit: 'mt' };
const DGIS_TAB: Record<TravelMode, string> = { drive: 'car', walk: 'pedestrian', bike: 'bicycle', transit: 'bus' };
const GOOGLE_TRAVEL: Record<TravelMode, string> = { drive: 'driving', walk: 'walking', bike: 'bicycling', transit: 'transit' };
const GOOGLE_NAV: Partial<Record<TravelMode, string>> = { drive: 'd', walk: 'w', bike: 'b' };
const APPLE_DIRFLG: Record<TravelMode, string> = { drive: 'd', walk: 'w', bike: 'c', transit: 'r' };
const PETAL_TYPE: Record<TravelMode, string> = { drive: 'drive', walk: 'walk', bike: 'bicycle', transit: 'bus' };
const OSMAND_PROFILE: Record<TravelMode, string> = { drive: 'car', walk: 'pedestrian', bike: 'bicycle', transit: 'public_transport' };

const PLACE_ZOOM = 16;

function yandexNavi(n: Normal, sign: (u: string) => string): Urls {
  let url: string;
  if (n.kind === 'search') url = `yandexnavi://map_search?text=${enc(n.query)}`;
  else if (n.kind === 'place') {
    url = `yandexnavi://show_point_on_map?lat=${n.la}&lon=${n.lo}&zoom=${PLACE_ZOOM}&no-balloon=${n.label ? 0 : 1}${n.label ? `&desc=${enc(n.label)}` : ''}`;
  } else {
    const from = n.from ? `lat_from=${n.from.la}&lon_from=${n.from.lo}&` : '';
    url = `yandexnavi://build_route_on_map?${from}lat_to=${n.la}&lon_to=${n.lo}`;
  }
  const signed = sign(url);
  return { android: signed, apple: signed, web: '' };
}

/** Yandex Maps' query: the same for the app (`yandexmaps://maps.yandex.ru/`) and the web. */
function yandexQuery(n: Normal): string {
  if (n.kind === 'search') return n.near ? `?ll=${n.near.lo},${n.near.la}&z=14&text=${enc(n.query)}` : `?text=${enc(n.query)}`;
  // pt and ll are longitude first; rtext is latitude first.
  if (n.kind === 'place') return `?pt=${n.lo},${n.la}&z=${PLACE_ZOOM}&l=map`;
  const from = n.from ? `${n.from.la},${n.from.lo}` : '';
  return `?rtext=${from}~${n.la},${n.lo}&rtt=${YANDEX_RTT[n.mode]}`;
}

function yandexMaps(n: Normal, host: string): Urls {
  const q = yandexQuery(n);
  const app = `yandexmaps://maps.yandex.ru/${q}`;
  return { android: app, apple: app, web: `https://${host}/maps/${q}` };
}

/** 2GIS paths take longitude first. */
function dgisPath(n: Normal): string {
  if (n.kind === 'search') return `search/${enc(n.query)}`;
  if (n.kind === 'place') return `geo/${n.lo},${n.la}`;
  // The start comes first; leaving it empty before the (encoded) bar starts where the person is.
  const from = n.from ? `${n.from.lo},${n.from.la}` : '';
  return `directions/tab/${DGIS_TAB[n.mode]}/points/${from}%7C${n.lo},${n.la}`;
}

function dgis(n: Normal, host: string): Urls {
  const path = dgisPath(n);
  return { android: `dgis://2gis.ru/${path}`, apple: `dgis://2gis.ru/${path}`, web: `https://${host}/${path}` };
}

function googleWeb(n: Normal): string {
  if (n.kind === 'search') return `https://www.google.com/maps/search/?api=1&query=${enc(n.query)}`;
  if (n.kind === 'place') return `https://www.google.com/maps/search/?api=1&query=${n.la},${n.lo}`;
  const origin = n.from ? `&origin=${n.from.la},${n.from.lo}` : '';
  return `https://www.google.com/maps/dir/?api=1${origin}&destination=${n.la},${n.lo}&travelmode=${GOOGLE_TRAVEL[n.mode]}`;
}

function google(n: Normal): Urls {
  const web = googleWeb(n);
  let android: string;
  let apple: string;
  if (n.kind === 'search') {
    android = geoUrl(n);
    apple = `comgooglemaps://?q=${enc(n.query)}${n.near ? `&center=${n.near.la},${n.near.lo}` : ''}`;
  } else if (n.kind === 'place') {
    android = geoUrl(n);
    apple = `comgooglemaps://?q=${n.la},${n.lo}&center=${n.la},${n.lo}&zoom=${PLACE_ZOOM}`;
  } else {
    // Turn-by-turn (`google.navigation:`) starts where the person is and has no transit; a set
    // start or transit takes the directions page, limited to the Maps app.
    const nav = GOOGLE_NAV[n.mode];
    android = n.from === undefined && nav ? `google.navigation:q=${n.la},${n.lo}&mode=${nav}` : web;
    const saddr = n.from ? `saddr=${n.from.la},${n.from.lo}&` : '';
    apple = `comgooglemaps://?${saddr}daddr=${n.la},${n.lo}&directionsmode=${GOOGLE_TRAVEL[n.mode]}`;
  }
  return { android, apple, web };
}

function appleMaps(n: Normal): Urls {
  let q: string;
  if (n.kind === 'search') q = `?q=${enc(n.query)}${n.near ? `&sll=${n.near.la},${n.near.lo}` : ''}`;
  else if (n.kind === 'place') q = `?ll=${n.la},${n.lo}&z=${PLACE_ZOOM}${n.label ? `&q=${enc(n.label)}` : ''}`;
  else {
    const saddr = n.from ? `saddr=${n.from.la},${n.from.lo}&` : '';
    q = `?${saddr}daddr=${n.la},${n.lo}&dirflg=${APPLE_DIRFLG[n.mode]}`;
  }
  // Apple's https link opens the Maps app on iOS and macOS and Apple Maps on the web.
  const url = `https://maps.apple.com/${q}`;
  return { android: '', apple: url, web: url };
}

function waze(n: Normal): Urls {
  let q: string;
  if (n.kind === 'search') q = `?q=${enc(n.query)}`;
  else if (n.kind === 'place') q = `?ll=${n.la},${n.lo}&z=${PLACE_ZOOM}`;
  else q = `?ll=${n.la},${n.lo}&navigate=yes`;
  const web = `https://waze.com/ul${q}`;
  // Waze's https link is its documented deep link on Android; iOS also has the `waze://` scheme,
  // which fails when Waze is missing (the https link would open Safari instead).
  return { android: web, apple: `waze://${q}`, web };
}

function petal(n: Normal): Urls {
  // Huawei documents these intents for Android only: there is no iOS link. `route` takes every
  // mode (`navigation` only drives); the web pages are the app links of the same actions.
  if (n.kind === 'search') return { android: `petalmaps://textSearch?text=${enc(n.query)}`, apple: '', web: `https://www.petalmaps.com/search/?q=${enc(n.query)}` };
  if (n.kind === 'place') {
    const q = `?marker=${n.la},${n.lo}&z=${PLACE_ZOOM}`;
    return { android: `petalmaps://poidetail${q}`, apple: '', web: `https://www.petalmaps.com/place/${q}` };
  }
  const saddr = n.from ? `saddr=${n.from.la},${n.from.lo}&` : '';
  const q = `?${saddr}daddr=${n.la},${n.lo}&type=${PETAL_TYPE[n.mode]}`;
  return { android: `petalmaps://route${q}`, apple: '', web: `https://www.petalmaps.com/routes/${q}` };
}

function osmand(n: Normal): Urls {
  // OsmAnd's apps open its own https links (osmand.net/map), on Android and iOS. The apps (5.3 and
  // newer) read `end`; the web page reads `end` or `finish`.
  let url: string;
  if (n.kind === 'place') url = `https://osmand.net/map/?pin=${n.la},${n.lo}#${PLACE_ZOOM}/${n.la}/${n.lo}`;
  else {
    const start = n.from ? `start=${n.from.la},${n.from.lo}&` : '';
    url = `https://osmand.net/map/navigate/?${start}end=${n.la},${n.lo}&profile=${OSMAND_PROFILE[n.mode]}`;
  }
  return { android: url, apple: url, web: url };
}

function citymapper(n: Normal): Urls {
  const start = n.kind === 'route' && n.from ? `&startcoord=${n.from.la},${n.from.lo}` : '';
  const name = n.label ? `&endname=${enc(n.label)}` : '';
  const q = `directions?endcoord=${n.la},${n.lo}${name}${start}`;
  return { android: `citymapper://${q}`, apple: `citymapper://${q}`, web: `https://citymapper.com/${q}` };
}

function urlsFor(app: MapAppId, n: Normal, o: Required<Pick<BuildOptions, 'webFallback' | 'yandexHost' | 'dgisHost'>> & { sign: (u: string) => string }): Urls {
  switch (app) {
    case 'yandex-navi': {
      const navi = yandexNavi(n, o.sign);
      return { ...navi, web: yandexMaps(n, o.yandexHost).web };
    }
    case 'yandex-maps':
      return yandexMaps(n, o.yandexHost);
    case '2gis':
      return dgis(n, o.dgisHost);
    case 'google-maps':
      return google(n);
    case 'apple-maps':
      return appleMaps(n);
    case 'waze':
      return waze(n);
    case 'petal-maps':
      return petal(n);
    case 'osmand':
      return osmand(n);
    case 'citymapper':
      return citymapper(n);
    case 'system':
      return { android: '', apple: '', web: urlsFor(o.webFallback, n, o).web };
  }
}

const isPhone = (p: MapPlatform) => p === 'android' || p === 'ios';

/**
 * What a platform tries, in order, until one opens:
 * - Android: the app's URL limited to its package, then `geo:` (Android's chooser of installed map
 *   apps), then the web page.
 * - iOS: the app's URL scheme, then Apple Maps, then the web page.
 * - macOS: Apple Maps for `apple-maps` and `system`; the web page otherwise.
 * - The web, Linux, Windows: the web page.
 */
export function attemptsFor(
  link: Omit<MapLink, 'attempts'>,
  platform: MapPlatform,
  systemFallback = true,
): MapAttempt[] {
  const out: MapAttempt[] = [];
  const add = (via: MapVia, url: string, androidPackage = '') => {
    if (url !== '' && !out.some((a) => a.url === url && a.androidPackage === androidPackage)) out.push({ via, url, androidPackage });
  };
  if (platform === 'android') {
    add('app', link.androidUrl, link.androidPackage);
    if (systemFallback || link.app === 'system') add('system', link.geoUrl);
  } else if (platform === 'ios') {
    add('app', link.appleUrl);
    // An app with no iOS link (Petal Maps) goes to its own page, not to Apple Maps.
    if ((systemFallback && link.appleUrl !== '') || link.app === 'system') add('system', link.appleMapsUrl);
  } else if (platform === 'macos') {
    if (link.app === 'apple-maps') add('app', link.appleUrl);
    if (link.app === 'system') add('system', link.appleMapsUrl);
  }
  add('web', link.webUrl);
  return out;
}

/** Whether an app is listed on a platform: Yandex Navigator only on phones; the system's maps only
 * where there is one (Android, iOS, macOS); Apple Maps not on Android, Linux or Windows. */
export function listedOn(app: MapAppId, platform: MapPlatform): boolean {
  if (PHONE_ONLY.has(app)) return isPhone(platform);
  if (app === 'system') return isPhone(platform) || platform === 'macos';
  if (app === 'apple-maps') return platform === 'ios' || platform === 'macos' || platform === 'web';
  return true;
}

/**
 * Every listed app's links for one target, in `options.apps` order. An app is left out when its
 * documented links cannot carry the target (`appSupports`), when it is not listed on the platform
 * (`listedOn`), or when the platform has nothing of it to open.
 */
export function buildLinks(target: MapTarget, options: BuildOptions = {}): MapLink[] {
  const n = normalizeTarget(target);
  const apps = options.apps ?? MAP_APPS;
  for (const a of apps) if (!isMapApp(a)) throw new TypeError(`unknown map app ${String(a)}`);
  const platform = options.platform ?? 'web';
  const webFallback = options.webFallback ?? 'google-maps';
  // Checked at run time too: app.ts may pass a value read from storage.
  const fallback: string = webFallback;
  if (!isMapApp(fallback) || fallback === 'system' || fallback === 'yandex-navi') {
    throw new TypeError(`webFallback must be an app with a web page, not ${String(webFallback)}`);
  }
  const o = {
    webFallback,
    yandexHost: options.yandexHost ?? 'yandex.ru',
    dgisHost: options.dgisHost ?? '2gis.ru',
    sign: options.signYandexNavi ?? ((u: string) => u),
  };
  const names: Partial<Record<MapAppId, string>> = { ...BRAND_NAMES, ...options.names };
  const systemFallback = options.systemFallback ?? true;
  const apple = appleMaps(n).apple;
  const out: MapLink[] = [];
  for (const app of new Set(apps)) {
    if (!listedOn(app, platform) || !appSupports(app, target)) continue;
    const name = names[app]?.trim() ?? '';
    if (name === '') throw new TypeError(`names.${app} is required: it has no brand name`);
    const u = urlsFor(app, n, o);
    const base = {
      app,
      name,
      androidUrl: u.android,
      androidPackage: u.android === '' ? '' : ANDROID_PACKAGES[app].join(','),
      appleUrl: u.apple,
      geoUrl: geoUrl(n),
      appleMapsUrl: apple,
      webUrl: u.web,
    };
    const attempts = attemptsFor(base, platform, systemFallback);
    if (attempts.length === 0) continue;
    out.push({ ...base, attempts });
  }
  return out;
}

/** The schemes to declare in app.json (`"open_url": {"schemes": [...]}`) so iOS and macOS may
 * open these apps' own URLs. Without them only the https pages open. */
export function requiredSchemes(apps: readonly MapAppId[] = MAP_APPS): string[] {
  return [...new Set(apps.map((a) => APPLE_SCHEMES[a]).filter((s) => s !== ''))];
}

/**
 * Run `attempts` through `launch` (true when something opened) and say what opened. The Contract
 * opener and the Android module follow this loop; it is here for tests and for other runtimes.
 */
export async function openFirst(
  attempts: readonly MapAttempt[],
  launch: (attempt: MapAttempt) => Promise<boolean> | boolean,
): Promise<{ via: MapVia | 'failed'; url: string }> {
  for (const attempt of attempts) {
    let opened = false;
    try {
      opened = await launch(attempt);
    } catch {
      opened = false;
    }
    if (opened) return { via: attempt.via, url: attempt.url };
  }
  return { via: 'failed', url: '' };
}

/**
 * The preferred-app helper. Exact keeps a setting in a root `state … persist` (a child component
 * cannot persist), so the app stores the id and this reads it back safely: the stored id when it
 * is still a listed app, else "" (ask each time). Use it after an update drops an app, or when a
 * kept id comes from another platform.
 */
export function preferredApp(stored: unknown, links: readonly Pick<MapLink, 'app'>[]): MapAppId | '' {
  return isMapApp(stored) && links.some((l) => l.app === stored) ? stored : '';
}
