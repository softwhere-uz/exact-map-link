// The example's data module: exact-map-link's `buildLinks` for the target the screen picked, on the
// platform the screen runs on, with the one name the app must give (`system`) in the app's words.
import type { Answer, Result, Sources } from './app.contract.d.ts';
import { buildLinks, preferredApp, type MapTarget, type TravelMode } from 'exact-map-link/links';

export const grants = '';

// Tashkent: Tashkent City Park, and Amir Temur Square as a set start for the route.
const PARK = { lat: 41.316245, lng: 69.249612 };
const SQUARE = { lat: 41.311151, lng: 69.279737 };

const MODES: readonly TravelMode[] = ['drive', 'walk', 'bike', 'transit'];

function target(kind: string, mode: string, label: string, query: string, fromSquare: boolean): MapTarget {
  if (kind === 'search') return { kind: 'search', query, near: PARK };
  if (kind === 'place') return { kind: 'place', ...PARK, label };
  const travel = MODES.includes(mode as TravelMode) ? (mode as TravelMode) : 'drive';
  return { kind: 'route', ...PARK, label, mode: travel, from: fromSquare ? SQUARE : undefined };
}

const sources: Sources = {
  mapLinks: ([kind, mode, platform, label, query, systemName, fromSquare]): Result<'mapLinks'> =>
    buildLinks(target(kind, mode, label, query, fromSquare), { platform, names: { system: systemName } }),
  // The kept preference, read back safely against the apps this platform lists.
  keptApp: ([stored, platform, systemName]): Result<'keptApp'> => ({
    app: preferredApp(stored, buildLinks(PARK, { platform, names: { system: systemName } })),
  }),
};
export const answer: Answer = (source, args, store, storage, native) => sources[source](args, store, storage, native);
