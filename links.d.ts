/** Every app this package can hand a target to, in the default picker order. */
export declare const MAP_APPS: readonly ['yandex-navi', 'yandex-maps', '2gis', 'google-maps', 'apple-maps', 'waze', 'petal-maps', 'osmand', 'citymapper', 'system'];
export type MapAppId = (typeof MAP_APPS)[number];
/** The apps' own names. Brand names are not translated by their makers, so these are only the
 * default; pass `names` to `buildLinks` for a localized one (`Яндекс Навигатор`). `system` (the
 * phone's own choice of map app) has no brand: the app must name it. */
export declare const BRAND_NAMES: Readonly<Record<Exclude<MapAppId, 'system'>, string>>;
/** Android packages, tried in order with `Intent.setPackage`. */
export declare const ANDROID_PACKAGES: Readonly<Record<MapAppId, readonly string[]>>;
/** The custom URL schemes `buildLinks` writes for iOS and macOS. Exact's `openURL` opens only
 * http, https, mailto and tel unless app.json declares the scheme (`open_url.schemes`). */
export declare const APPLE_SCHEMES: Readonly<Record<MapAppId, string>>;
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
export declare function isMapApp(value: unknown): value is MapAppId;
/** Locale-free fixed decimals: a comma-decimal locale never writes "41,3". */
export declare function coord(n: number): string;
interface Normal {
    kind: TargetKind;
    la: string;
    lo: string;
    label: string;
    from?: {
        la: string;
        lo: string;
    };
    mode: TravelMode;
    query: string;
    near?: {
        la: string;
        lo: string;
    };
}
/** Validates a target and settles its kind and mode. Throws TypeError/RangeError on bad input. */
export declare function normalizeTarget(t: MapTarget): Normal;
/** Whether an app's links can carry this target (its kind, its mode, a set start). */
export declare function appSupports(app: MapAppId, target: MapTarget): boolean;
/** `geo:` (RFC 5870 as Android reads it): a pin with a label, or a search. The label's parentheses
 * would end it early, so they go. */
export declare function geoUrl(n: Normal): string;
/**
 * What a platform tries, in order, until one opens:
 * - Android: the app's URL limited to its package, then `geo:` (Android's chooser of installed map
 *   apps), then the web page.
 * - iOS: the app's URL scheme, then Apple Maps, then the web page.
 * - macOS: Apple Maps for `apple-maps` and `system`; the web page otherwise.
 * - The web, Linux, Windows: the web page.
 */
export declare function attemptsFor(link: Omit<MapLink, 'attempts'>, platform: MapPlatform, systemFallback?: boolean): MapAttempt[];
/** Whether an app is listed on a platform: Yandex Navigator only on phones; the system's maps only
 * where there is one (Android, iOS, macOS); Apple Maps not on Android, Linux or Windows. */
export declare function listedOn(app: MapAppId, platform: MapPlatform): boolean;
/**
 * Every listed app's links for one target, in `options.apps` order. An app is left out when its
 * documented links cannot carry the target (`appSupports`), when it is not listed on the platform
 * (`listedOn`), or when the platform has nothing of it to open.
 */
export declare function buildLinks(target: MapTarget, options?: BuildOptions): MapLink[];
/** The schemes to declare in app.json (`"open_url": {"schemes": [...]}`) so iOS and macOS may
 * open these apps' own URLs. Without them only the https pages open. */
export declare function requiredSchemes(apps?: readonly MapAppId[]): string[];
/**
 * Run `attempts` through `launch` (true when something opened) and say what opened. The Contract
 * opener and the Android module follow this loop; it is here for tests and for other runtimes.
 */
export declare function openFirst(attempts: readonly MapAttempt[], launch: (attempt: MapAttempt) => Promise<boolean> | boolean): Promise<{
    via: MapVia | 'failed';
    url: string;
}>;
/**
 * The preferred-app helper. Exact keeps a setting in a root `state … persist` (a child component
 * cannot persist), so the app stores the id and this reads it back safely: the stored id when it
 * is still a listed app, else "" (ask each time). Use it after an update drops an app, or when a
 * kept id comes from another platform.
 */
export declare function preferredApp(stored: unknown, links: readonly Pick<MapLink, 'app'>[]): MapAppId | '';
export {};
