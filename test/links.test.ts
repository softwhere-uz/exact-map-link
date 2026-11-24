// `bun test`: every app's URLs against its provider's documented format, for a route, a place and a
// search, and the order each platform falls back in when an app is not installed.
//
// Sources (checked 2026-11-23):
// - Yandex Maps app and web: yandex.com/dev/yandex-apps-launch-maps (pt/ll lon,lat; rtext lat,lon;
//   rtt auto|mt|pd|bc; text)
// - Yandex Navigator: build_route_on_map (lat_to, lon_to, lat_from, lon_from), show_point_on_map
//   (lat, lon, zoom, no-balloon, desc), map_search (text); optional client + signature
// - 2GIS: help.2gis.ru "Разработчикам: запуск действия в мобильном приложении через deeplink"
//   (directions/tab/car|bus|pedestrian|bicycle/points/lon,lat|lon,lat; geo/lon,lat; search/text)
// - Google Maps: developers.google.com/maps/documentation/urls (api=1 search and dir, travelmode),
//   Android intents (google.navigation:q=…&mode=d|w|b|l, geo:), iOS comgooglemaps:// (saddr, daddr,
//   directionsmode, q, center, zoom)
// - Apple Maps: Map Links (ll, q, z, saddr, daddr, dirflg d|w|r; c for cycling on iOS 18.4+)
// - Waze: developers.google.com/waze/deeplinks (waze.com/ul?ll=…&navigate=yes, q, z)
// - Petal Maps: Huawei Map Kit "Petal Maps Intents" (route: saddr, daddr, type drive|walk|bicycle|bus;
//   poidetail: marker, z; textSearch: text), Android only
// - OsmAnd: osmand.net/map/?pin=lat,lon#z/lat/lon, and map/navigate/?start&end&profile as OsmAnd r5.3's
//   IntentHelper reads it (the web reads `end` too)
// - Citymapper: citymapper.com "Launch Citymapper for directions" (directions?endcoord, endname, startcoord)
import { describe, expect, test } from 'bun:test';
import {
  ANDROID_PACKAGES,
  BRAND_NAMES,
  MAP_APPS,
  appSupports,
  attemptsFor,
  buildLinks,
  coord,
  isMapApp,
  openFirst,
  preferredApp,
  requiredSchemes,
  type MapAppId,
  type MapAttempt,
  type MapLink,
  type MapTarget,
} from '../links.ts';

const TO = { lat: 41.2756, lng: 69.2034 };
const FROM = { lat: 41.311, lng: 69.2797 };
const NAMES = { system: 'Phone maps' };

function link(app: MapAppId, target: MapTarget, platform = 'android'): MapLink {
  const l = buildLinks(target, { apps: [app], names: NAMES, platform }).find((x) => x.app === app);
  if (!l) throw new Error(`${app} is not listed for ${JSON.stringify(target)} on ${platform}`);
  return l;
}

describe('Yandex Navigator', () => {
  test('builds a route to the point, and from a set start', () => {
    expect(link('yandex-navi', TO).androidUrl).toBe('yandexnavi://build_route_on_map?lat_to=41.275600&lon_to=69.203400');
    expect(link('yandex-navi', { ...TO, from: FROM }).androidUrl).toBe(
      'yandexnavi://build_route_on_map?lat_from=41.311000&lon_from=69.279700&lat_to=41.275600&lon_to=69.203400',
    );
  });
  test('shows a point with its description, and searches', () => {
    expect(link('yandex-navi', { ...TO, kind: 'place', label: 'Tokbor Chilonzor' }).androidUrl).toBe(
      'yandexnavi://show_point_on_map?lat=41.275600&lon=69.203400&zoom=16&no-balloon=0&desc=Tokbor%20Chilonzor',
    );
    expect(link('yandex-navi', { ...TO, kind: 'place' }).androidUrl).toBe('yandexnavi://show_point_on_map?lat=41.275600&lon=69.203400&zoom=16&no-balloon=1');
    expect(link('yandex-navi', { query: 'заправка' }).androidUrl).toBe('yandexnavi://map_search?text=%D0%B7%D0%B0%D0%BF%D1%80%D0%B0%D0%B2%D0%BA%D0%B0');
  });
  test('has its package, the same URL on iOS, and Yandex Maps web as its page', () => {
    const l = link('yandex-navi', TO);
    expect(l.androidPackage).toBe('ru.yandex.yandexnavi');
    expect(l.appleUrl).toBe(l.androidUrl);
    expect(l.webUrl).toBe('https://yandex.ru/maps/?rtext=~41.275600,69.203400&rtt=auto');
  });
  test('signs its URLs when the app gives a signer', () => {
    const [l] = buildLinks(TO, { apps: ['yandex-navi'], platform: 'android', signYandexNavi: (u) => `${u}&client=007&signature=abc` });
    expect(l.androidUrl).toBe('yandexnavi://build_route_on_map?lat_to=41.275600&lon_to=69.203400&client=007&signature=abc');
    expect(l.webUrl).not.toContain('signature');
  });
  test('drives only, and is listed only on phones', () => {
    expect(appSupports('yandex-navi', { ...TO, mode: 'walk' })).toBe(false);
    for (const platform of ['web', 'linux', 'windows', 'macos']) {
      expect(buildLinks(TO, { platform, names: NAMES }).some((l) => l.app === 'yandex-navi')).toBe(false);
    }
    expect(buildLinks(TO, { platform: 'ios', names: NAMES }).some((l) => l.app === 'yandex-navi')).toBe(true);
  });
});

describe('Yandex Maps', () => {
  test('routes with rtext (latitude first) and each rtt', () => {
    expect(link('yandex-maps', TO).androidUrl).toBe('yandexmaps://maps.yandex.ru/?rtext=~41.275600,69.203400&rtt=auto');
    const rtt = (mode: 'walk' | 'bike' | 'transit') => new URL(link('yandex-maps', { ...TO, mode }).webUrl).searchParams.get('rtt');
    expect([rtt('walk'), rtt('bike'), rtt('transit')]).toEqual(['pd', 'bc', 'mt']);
    expect(link('yandex-maps', { ...TO, from: FROM }).webUrl).toBe('https://yandex.ru/maps/?rtext=41.311000,69.279700~41.275600,69.203400&rtt=auto');
  });
  test('shows a place with pt (longitude first) and searches with text near ll', () => {
    expect(link('yandex-maps', { ...TO, kind: 'place' }).androidUrl).toBe('yandexmaps://maps.yandex.ru/?pt=69.203400,41.275600&z=16&l=map');
    expect(link('yandex-maps', { query: 'cafe wi-fi' }).webUrl).toBe('https://yandex.ru/maps/?text=cafe%20wi-fi');
    expect(link('yandex-maps', { query: 'cafe', near: FROM }).webUrl).toBe('https://yandex.ru/maps/?ll=69.279700,41.311000&z=14&text=cafe');
  });
  test('takes another Yandex host for the web', () => {
    const [l] = buildLinks(TO, { apps: ['yandex-maps'], yandexHost: 'yandex.uz' });
    expect(l.webUrl).toBe('https://yandex.uz/maps/?rtext=~41.275600,69.203400&rtt=auto');
    expect(link('yandex-maps', TO).androidPackage).toBe('ru.yandex.yandexmaps');
  });
});

describe('2GIS', () => {
  test('routes longitude first, with each documented tab', () => {
    expect(link('2gis', TO).androidUrl).toBe('dgis://2gis.ru/directions/tab/car/points/%7C69.203400,41.275600');
    expect(link('2gis', { ...TO, from: FROM, mode: 'walk' }).androidUrl).toBe(
      'dgis://2gis.ru/directions/tab/pedestrian/points/69.279700,41.311000%7C69.203400,41.275600',
    );
    expect(link('2gis', { ...TO, mode: 'transit' }).webUrl).toBe('https://2gis.ru/directions/tab/bus/points/%7C69.203400,41.275600');
    expect(link('2gis', { ...TO, mode: 'bike' }).webUrl).toBe('https://2gis.ru/directions/tab/bicycle/points/%7C69.203400,41.275600');
  });
  test('shows a place, searches, and takes another host', () => {
    expect(link('2gis', { ...TO, kind: 'place' }).webUrl).toBe('https://2gis.ru/geo/69.203400,41.275600');
    expect(link('2gis', { query: 'EV charging' }).androidUrl).toBe('dgis://2gis.ru/search/EV%20charging');
    const [l] = buildLinks(TO, { apps: ['2gis'], dgisHost: '2gis.uz' });
    expect(l.webUrl).toBe('https://2gis.uz/directions/tab/car/points/%7C69.203400,41.275600');
    expect(link('2gis', TO).androidPackage).toBe('ru.dublgis.dgismobile');
  });
});

describe('Google Maps', () => {
  test('uses turn-by-turn on Android, the directions page with a start or transit', () => {
    expect(link('google-maps', TO).androidUrl).toBe('google.navigation:q=41.275600,69.203400&mode=d');
    expect(link('google-maps', { ...TO, mode: 'walk' }).androidUrl).toBe('google.navigation:q=41.275600,69.203400&mode=w');
    expect(link('google-maps', { ...TO, mode: 'bike' }).androidUrl).toBe('google.navigation:q=41.275600,69.203400&mode=b');
    expect(link('google-maps', { ...TO, mode: 'transit' }).androidUrl).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=41.275600,69.203400&travelmode=transit',
    );
    expect(link('google-maps', { ...TO, from: FROM }).androidUrl).toBe(
      'https://www.google.com/maps/dir/?api=1&origin=41.311000,69.279700&destination=41.275600,69.203400&travelmode=driving',
    );
    expect(link('google-maps', TO).androidPackage).toBe('com.google.android.apps.maps');
  });
  test('uses comgooglemaps:// on iOS with directionsmode', () => {
    expect(link('google-maps', TO, 'ios').appleUrl).toBe('comgooglemaps://?daddr=41.275600,69.203400&directionsmode=driving');
    expect(link('google-maps', { ...TO, from: FROM, mode: 'bike' }, 'ios').appleUrl).toBe(
      'comgooglemaps://?saddr=41.311000,69.279700&daddr=41.275600,69.203400&directionsmode=bicycling',
    );
    expect(link('google-maps', { ...TO, kind: 'place' }, 'ios').appleUrl).toBe('comgooglemaps://?q=41.275600,69.203400&center=41.275600,69.203400&zoom=16');
    expect(link('google-maps', { query: 'pizza' }, 'ios').appleUrl).toBe('comgooglemaps://?q=pizza');
  });
  test('writes Maps URLs (api=1) for the web and a pin or search as geo: on Android', () => {
    expect(link('google-maps', { ...TO, kind: 'place' }).webUrl).toBe('https://www.google.com/maps/search/?api=1&query=41.275600,69.203400');
    expect(link('google-maps', { query: 'Tashkent City' }).webUrl).toBe('https://www.google.com/maps/search/?api=1&query=Tashkent%20City');
    expect(link('google-maps', { ...TO, kind: 'place', label: 'Beon' }).androidUrl).toBe('geo:41.275600,69.203400?q=41.275600,69.203400(Beon)');
    expect(link('google-maps', { query: 'Tashkent City' }).androidUrl).toBe('geo:0,0?q=Tashkent%20City');
  });
});

describe('Apple Maps', () => {
  test('uses its https link with saddr, daddr and dirflg', () => {
    expect(link('apple-maps', TO, 'ios').appleUrl).toBe('https://maps.apple.com/?daddr=41.275600,69.203400&dirflg=d');
    const flag = (mode: 'walk' | 'bike' | 'transit') => new URL(link('apple-maps', { ...TO, mode }, 'ios').appleUrl).searchParams.get('dirflg');
    expect([flag('walk'), flag('bike'), flag('transit')]).toEqual(['w', 'c', 'r']);
    expect(link('apple-maps', { ...TO, from: FROM }, 'ios').webUrl).toBe('https://maps.apple.com/?saddr=41.311000,69.279700&daddr=41.275600,69.203400&dirflg=d');
  });
  test('shows a place with ll and q, and searches with q near sll', () => {
    expect(link('apple-maps', { ...TO, kind: 'place', label: 'Beon' }, 'ios').appleUrl).toBe('https://maps.apple.com/?ll=41.275600,69.203400&z=16&q=Beon');
    expect(link('apple-maps', { query: 'cafe', near: FROM }, 'web').webUrl).toBe('https://maps.apple.com/?q=cafe&sll=41.311000,69.279700');
  });
  test('is listed on iOS, macOS and the web only', () => {
    const has = (platform: string) => buildLinks(TO, { platform, names: NAMES }).some((l) => l.app === 'apple-maps');
    expect([has('ios'), has('macos'), has('web'), has('android'), has('linux'), has('windows')]).toEqual([true, true, true, false, false, false]);
  });
});

describe('Waze', () => {
  test('navigates with its https deep link, waze:// on iOS', () => {
    const l = link('waze', TO);
    expect(l.androidUrl).toBe('https://waze.com/ul?ll=41.275600,69.203400&navigate=yes');
    expect(l.androidPackage).toBe('com.waze');
    expect(link('waze', TO, 'ios').appleUrl).toBe('waze://?ll=41.275600,69.203400&navigate=yes');
  });
  test('shows a place with z and searches with q', () => {
    expect(link('waze', { ...TO, kind: 'place' }).webUrl).toBe('https://waze.com/ul?ll=41.275600,69.203400&z=16');
    expect(link('waze', { query: 'Chorsu' }).webUrl).toBe('https://waze.com/ul?q=Chorsu');
  });
  test('drives only and cannot take a set start', () => {
    expect(appSupports('waze', { ...TO, mode: 'transit' })).toBe(false);
    expect(appSupports('waze', { ...TO, from: FROM })).toBe(false);
  });
});

describe('Petal Maps', () => {
  test('routes with daddr, saddr and each type', () => {
    expect(link('petal-maps', TO).androidUrl).toBe('petalmaps://route?daddr=41.275600,69.203400&type=drive');
    expect(link('petal-maps', { ...TO, from: FROM, mode: 'walk' }).webUrl).toBe(
      'https://www.petalmaps.com/routes/?saddr=41.311000,69.279700&daddr=41.275600,69.203400&type=walk',
    );
    const type = (mode: 'bike' | 'transit') => new URL(link('petal-maps', { ...TO, mode }).webUrl).searchParams.get('type');
    expect([type('bike'), type('transit')]).toEqual(['bicycle', 'bus']);
    expect(link('petal-maps', TO).androidPackage).toBe('com.huawei.maps.app');
  });
  test('shows a place by its marker, and searches', () => {
    const l = link('petal-maps', { ...TO, kind: 'place' });
    expect(l.androidUrl).toBe('petalmaps://poidetail?marker=41.275600,69.203400&z=16');
    expect(l.webUrl).toBe('https://www.petalmaps.com/place/?marker=41.275600,69.203400&z=16');
    expect(link('petal-maps', { query: 'hotel' }).androidUrl).toBe('petalmaps://textSearch?text=hotel');
    expect(link('petal-maps', { query: 'hotel' }).webUrl).toBe('https://www.petalmaps.com/search/?q=hotel');
  });
  test('has no iOS link, so iOS opens its page and not Apple Maps', () => {
    const l = link('petal-maps', TO, 'ios');
    expect(l.appleUrl).toBe('');
    expect(l.attempts.map((a) => a.via)).toEqual(['web']);
  });
});

describe('OsmAnd', () => {
  test('uses its own https links, which its apps open', () => {
    expect(link('osmand', { ...TO, kind: 'place' }).androidUrl).toBe('https://osmand.net/map/?pin=41.275600,69.203400#16/41.275600/69.203400');
    expect(link('osmand', { ...TO, from: FROM, mode: 'bike' }).webUrl).toBe(
      'https://osmand.net/map/navigate/?start=41.311000,69.279700&end=41.275600,69.203400&profile=bicycle',
    );
    expect(link('osmand', TO).androidUrl).toBe('https://osmand.net/map/navigate/?end=41.275600,69.203400&profile=car');
    expect(link('osmand', { ...TO, mode: 'transit' }).androidUrl).toBe('https://osmand.net/map/navigate/?end=41.275600,69.203400&profile=public_transport');
  });
  test('tries the paid app, then the free one', () => {
    expect(link('osmand', TO).androidPackage).toBe('net.osmand.plus,net.osmand');
    expect(appSupports('osmand', { query: 'x' })).toBe(false);
  });
});

describe('Citymapper', () => {
  test('gives directions with endcoord, endname and startcoord', () => {
    const l = link('citymapper', { ...TO, mode: 'transit', label: 'Chilonzor', from: FROM });
    expect(l.androidUrl).toBe('citymapper://directions?endcoord=41.275600,69.203400&endname=Chilonzor&startcoord=41.311000,69.279700');
    expect(l.webUrl).toBe('https://citymapper.com/directions?endcoord=41.275600,69.203400&endname=Chilonzor&startcoord=41.311000,69.279700');
    expect(l.androidPackage).toBe('com.citymapper.app.release');
  });
  test('does not drive or search', () => {
    expect(appSupports('citymapper', TO)).toBe(false);
    expect(appSupports('citymapper', { query: 'x' })).toBe(false);
    expect(appSupports('citymapper', { ...TO, kind: 'place' })).toBe(true);
  });
});

describe('the system maps', () => {
  test('is geo: on Android, Apple Maps on iOS and macOS, unlisted elsewhere', () => {
    const android = link('system', { ...TO, kind: 'place', label: 'Beon (Yunusobod)' });
    expect(android.attempts.map((a) => a.url)).toEqual([
      'geo:41.275600,69.203400?q=41.275600,69.203400(Beon%20%20Yunusobod)',
      'https://www.google.com/maps/search/?api=1&query=41.275600,69.203400',
    ]);
    expect(link('system', TO, 'ios').attempts.map((a) => a.via)).toEqual(['system', 'web']);
    expect(link('system', TO, 'macos').attempts[0].url).toBe('https://maps.apple.com/?daddr=41.275600,69.203400&dirflg=d');
    expect(buildLinks(TO, { platform: 'web', names: NAMES }).some((l) => l.app === 'system')).toBe(false);
  });
  test('takes its web page from webFallback', () => {
    const [l] = buildLinks(TO, { apps: ['system'], names: NAMES, platform: 'android', webFallback: 'osmand' });
    expect(l.webUrl).toBe('https://osmand.net/map/navigate/?end=41.275600,69.203400&profile=car');
  });
  test('needs a name from the app', () => {
    expect(() => buildLinks(TO, { apps: ['system'], platform: 'android' })).toThrow('names.system is required');
  });
});

describe('fallback order', () => {
  const navi = link('yandex-navi', TO);

  test('Android: the app by package, then the geo: chooser, then the web', () => {
    expect(navi.attempts).toEqual([
      { via: 'app', url: navi.androidUrl, androidPackage: 'ru.yandex.yandexnavi' },
      { via: 'system', url: navi.geoUrl, androidPackage: '' },
      { via: 'web', url: navi.webUrl, androidPackage: '' },
    ]);
  });
  test('iOS: the app scheme, then Apple Maps, then the web', () => {
    const l = link('google-maps', TO, 'ios');
    expect(l.attempts.map((a) => [a.via, a.url])).toEqual([
      ['app', 'comgooglemaps://?daddr=41.275600,69.203400&directionsmode=driving'],
      ['system', 'https://maps.apple.com/?daddr=41.275600,69.203400&dirflg=d'],
      ['web', 'https://www.google.com/maps/dir/?api=1&destination=41.275600,69.203400&travelmode=driving'],
    ]);
  });
  test('systemFallback: false skips the system maps', () => {
    const [l] = buildLinks(TO, { apps: ['waze'], platform: 'android', systemFallback: false });
    expect(l.attempts.map((a) => a.via)).toEqual(['app', 'web']);
  });
  test('the web, Linux and Windows have only the web page; macOS adds Apple Maps', () => {
    for (const platform of ['web', 'linux', 'windows']) {
      for (const l of buildLinks(TO, { platform })) expect(l.attempts).toEqual([{ via: 'web', url: l.webUrl, androidPackage: '' }]);
    }
    expect(link('apple-maps', TO, 'macos').attempts.map((a) => a.via)).toEqual(['app']);
    expect(link('waze', TO, 'macos').attempts.map((a) => a.via)).toEqual(['web']);
  });
  test('attemptsFor never repeats an attempt', () => {
    const l = link('apple-maps', TO, 'ios');
    expect(attemptsFor(l, 'ios').map((a) => a.url)).toEqual(['https://maps.apple.com/?daddr=41.275600,69.203400&dirflg=d']);
  });
  test('an app that is not installed falls back to the geo: chooser', async () => {
    const launch = (a: MapAttempt) => (a.androidPackage ? false : a.url.startsWith('geo:'));
    expect(await openFirst(navi.attempts, launch)).toEqual({ via: 'system', url: navi.geoUrl });
  });
  test('an installed app opens itself; a throw counts as not opened', async () => {
    expect(await openFirst(navi.attempts, (a) => a.via === 'app')).toEqual({ via: 'app', url: navi.androidUrl });
    const launch = (a: MapAttempt) => {
      if (a.via !== 'web') throw new Error('ActivityNotFoundException');
      return true;
    };
    expect(await openFirst(navi.attempts, launch)).toEqual({ via: 'web', url: navi.webUrl });
    expect(await openFirst(navi.attempts, () => false)).toEqual({ via: 'failed', url: '' });
  });
});

describe('buildLinks', () => {
  test('lists every app in order, by brand name, minus what the platform lacks', () => {
    expect(buildLinks(TO, { platform: 'android', names: NAMES }).map((l) => l.app)).toEqual([
      'yandex-navi', 'yandex-maps', '2gis', 'google-maps', 'waze', 'petal-maps', 'osmand', 'system',
    ]);
    expect(buildLinks(TO, { platform: 'android', names: NAMES })[3].name).toBe('Google Maps');
  });
  test('takes the app’s order, names and subset', () => {
    const l = buildLinks(TO, { apps: ['waze', 'yandex-maps'], names: { 'yandex-maps': 'Яндекс Карты' } });
    expect(l.map((x) => [x.app, x.name])).toEqual([['waze', 'Waze'], ['yandex-maps', 'Яндекс Карты']]);
  });
  test('refuses bad input', () => {
    expect(() => buildLinks({ lat: 91, lng: 0 })).toThrow(RangeError);
    expect(() => buildLinks({ lat: 0, lng: Number.NaN })).toThrow(RangeError);
    expect(() => buildLinks({ ...TO, from: { lat: 0, lng: 200 } })).toThrow('from.lng');
    expect(() => buildLinks({ kind: 'search', query: '  ' })).toThrow('a search needs a query');
    expect(() => buildLinks({ ...TO, mode: 'fly' as never })).toThrow('unknown mode');
    expect(() => buildLinks(TO, { apps: ['mapsme' as never] })).toThrow('unknown map app');
    expect(() => buildLinks(TO, { webFallback: 'system' as never })).toThrow('webFallback');
  });
  test('writes coordinates to six places with a point', () => {
    expect(coord(39.65417123)).toBe('39.654171');
    expect(coord(-0.1)).toBe('-0.100000');
    expect(link('google-maps', { lat: 39.65417123, lng: 66.959721999 }).webUrl).toContain('destination=39.654171,66.959722');
  });
  test('every listed link has a name, attempts and only known Android packages', () => {
    for (const platform of ['android', 'ios', 'macos', 'web', 'linux', 'windows']) {
      for (const t of [TO, { ...TO, kind: 'place' as const }, { query: 'q' }]) {
        for (const l of buildLinks(t, { platform, names: NAMES })) {
          expect(l.name).not.toBe('');
          expect(l.attempts.length).toBeGreaterThan(0);
          if (l.androidPackage) expect(l.androidPackage.split(',')).toEqual([...ANDROID_PACKAGES[l.app]]);
        }
      }
    }
  });
});

describe('helpers', () => {
  test('requiredSchemes names the schemes app.json must declare', () => {
    expect(requiredSchemes()).toEqual(['yandexnavi', 'yandexmaps', 'dgis', 'comgooglemaps', 'waze', 'citymapper']);
    expect(requiredSchemes(['apple-maps', 'osmand', 'google-maps'])).toEqual(['comgooglemaps']);
  });
  test('preferredApp keeps a stored app only while it is listed', () => {
    const links = buildLinks(TO, { platform: 'web' });
    expect(preferredApp('waze', links)).toBe('waze');
    expect(preferredApp('yandex-navi', links)).toBe('');
    expect(preferredApp(42, links)).toBe('');
    expect(isMapApp('mapsme')).toBe(false);
  });
  test('every app but the system maps has a brand name', () => {
    for (const app of MAP_APPS) expect(app === 'system' || (BRAND_NAMES as Record<string, string>)[app] !== undefined).toBe(true);
  });
});
