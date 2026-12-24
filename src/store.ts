// What the page remembers: the colours that were taken off the slab, and the switches. Never changed in place, so React sees every change.
import { colour, parts, type Colour, type Parts } from './colour/recipe.ts';

export type Swatch = { id: number; parts: Parts; colour: Colour };
export type State = { picks: Swatch[]; at: number; sound: boolean; edge: boolean };
const KEY = 'dollop',
  MOST = 7;
let state: State = { picks: [], at: -1, sound: true, edge: false },
  next = 1;
const ears = new Set<() => void>();
export const swatch = (p: Parts): Swatch => ({ id: next++, parts: p, colour: colour(p) });
export function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    state = { ...state, sound: s.sound !== false };
  } catch {
    // a browser that keeps nothing starts afresh every time
  }
}
function set(more: Partial<State>) {
  state = { ...state, ...more };
  try {
    localStorage.setItem(KEY, JSON.stringify({ sound: state.sound }));
  } catch {
    // see above
  }
  for (const f of ears) f();
}
export const get = () => state;
export const subscribe = (f: () => void) => {
  ears.add(f);
  return () => ears.delete(f);
};
export function pick(mix: ArrayLike<number>) {
  const s = swatch(parts(mix)),
    same = state.picks.findIndex((p) => p.parts.join() === s.parts.join());
  if (same >= 0) return set({ at: state.picks[same].id });
  set({ picks: [...state.picks, s].slice(-MOST), at: s.id });
}
export const choose = (id: number) => set({ at: id });
export const drop = (id: number) => {
  const picks = state.picks.filter((p) => p.id !== id);
  set({ picks, at: state.at === id ? (picks.at(-1)?.id ?? -1) : state.at });
};
export const setSound = (sound: boolean) => set({ sound });
export const setEdge = (edge: boolean) => set({ edge });
