/** Saves pins and view settings of the learning map in `map/state.json`, which gh-md-editor writes too. */
import { stateProblem } from '../../../plugin/skills/teach-ide/scripts/map-files.mjs';
import { MapWriteError, changeMapFile } from './map-lock.ts';

export type Pin = { parent: string; dx: number; dy: number };
export type MapSettings = {
  hold: number; center: number; repel: number; link: number; linkDistance: number; nodeSize: number; linkThickness: number; labelZoom: number;
  showPrinciples: boolean; showGuesses: boolean; onlyMatches: boolean; practiceColours: boolean;
};
export type MapState = {
  version: 1; pins: Record<string, Pin>; settings: Partial<MapSettings>;
  overrides: { version: 1; remove: { from: string; to: string; kind?: string }[]; main: Record<string, string> };
};
/** Only what is named here changes. null removes a pin, or puts a setting back to its default. */
export type MapChange = { pins?: Record<string, Pin | null>; settings?: { [K in keyof MapSettings]?: MapSettings[K] | null } };

const SETTINGS = ['hold', 'center', 'repel', 'link', 'linkDistance', 'nodeSize', 'linkThickness', 'labelZoom', 'showPrinciples', 'showGuesses', 'onlyMatches', 'practiceColours'];
const MAX_PINS = 20_000;

const emptyState = (): MapState => ({ version: 1, pins: {}, settings: {}, overrides: { version: 1, remove: [], main: {} } });
const isId = (id: string) => id.length > 0 && id.length <= 500 && id !== '__proto__';
const refuse = (message: string) => new MapWriteError('refused', `${message}. Nothing was saved.`);

function changed(now: MapState, { pins = {}, settings = {} }: MapChange): MapState {
  const next = { ...now, pins: { ...now.pins }, settings: { ...now.settings } as Record<string, unknown> };
  for (const [id, pin] of Object.entries(pins)) {
    if (!isId(id)) throw refuse('A pin needs the id of a map item');
    if (pin === null) delete next.pins[id];
    else next.pins[id] = { ...next.pins[id], parent: pin.parent, dx: pin.dx, dy: pin.dy };
  }
  for (const [key, value] of Object.entries(settings)) {
    if (!SETTINGS.includes(key)) throw refuse(`"${key.slice(0, 40)}" is not a map setting`);
    if (value === null) delete next.settings[key];
    else next.settings[key] = value;
  }
  const problem = stateProblem(next);
  if (problem) throw refuse(`This change is not valid: the map ${problem}`);
  if (Object.keys(next.pins).length > MAX_PINS) throw refuse(`The map keeps at most ${MAX_PINS} pins`);
  return next as MapState;
}

/** → the whole state as saved. Throws a MapWriteError when nothing was saved. */
export const changeMap = (change: MapChange): Promise<MapState> =>
  changeMapFile<MapState>('state.json', emptyState(), stateProblem, (now) => changed(now, change));
