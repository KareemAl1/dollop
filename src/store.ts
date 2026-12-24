// What the page remembers: the colours that were taken off the slab, the switches, and what can be undone. Never changed in place, so React sees every change.
import { colour, parts, type Colour, type Parts } from './colour/recipe.ts';
import type { Lab } from './colour/cie.ts';
import { History, type Deed } from './history.ts';
import { MOST } from './palette/link.ts';
import { unique, word } from './palette/names.ts';

export type Swatch = { id: number; parts: Parts; colour: Colour };
export type State = {
  picks: Swatch[]; // what the visitor took. Until then the page wears ours
  at: number; // the chosen one
  sound: boolean;
  motion: boolean;
  edge: boolean;
  look: number; // which slab
  kept: boolean; // there is a slab with work on it to come back to
  back: boolean; // and that is the one that is shown now
  undo: string | null;
  redo: string | null;
  before: Parts[] | null; // the visitor's own palette, while a palette from a link is shown
};
const KEY = 'dollop';
let state: State = {
    picks: [],
    at: -1,
    sound: true,
    motion: true,
    edge: false,
    look: 0,
    kept: false,
    back: false,
    undo: null,
    redo: null,
    before: null,
  },
  next = 1;
const ears = new Set<() => void>();
export const swatch = (p: Parts): Swatch => ({ id: next++, parts: p, colour: colour(p) });
// Until somebody takes a colour: five mixes off the first slab
export const OURS: Swatch[] = (
  [
    [1, 0, 0, 0, 0, 5, 0, 0],
    [0, 3, 0, 0, 0, 1, 0, 0],
    [0, 8, 1, 0, 0, 0, 0, 0],
    [60, 0, 0, 0, 0, 1, 0, 0],
    [0, 0, 0, 0, 0, 5, 0, 1],
  ] as Parts[]
).map(swatch);

export const get = () => state;
export const palette = (s: State) => (s.picks.length ? s.picks : OURS);
export const chosen = (s: State) =>
  Math.max(
    0,
    palette(s).findIndex((p) => p.id === s.at),
  );
export const names = (all: Swatch[]) => unique(all.map((p) => word(p.colour.lab)));
export const subscribe = (f: () => void) => {
  ears.add(f);
  return () => ears.delete(f);
};
const isParts = (p: unknown): p is Parts =>
  Array.isArray(p) && p.length === 8 && p.every((n) => Number.isInteger(n) && n >= 0) && p.some((n) => n > 0);
export function load() {
  try {
    const s: unknown = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (!s || typeof s !== 'object') return;
    const old = s as { [k in keyof State]?: unknown },
      picks = (Array.isArray(old.picks) ? old.picks : []).filter(isParts).slice(0, MOST).map(swatch),
      at = typeof old.at === 'number' ? old.at : 0;
    state = {
      ...state,
      picks,
      at: picks[at]?.id ?? -1,
      sound: old.sound !== false,
      motion: old.motion !== false,
      kept: old.kept === true,
      back: old.kept === true,
      look: old.kept === true && typeof old.look === 'number' ? old.look : 0,
    };
  } catch {
    // a browser that keeps nothing starts afresh every time
  }
}
export function set(more: Partial<State>) {
  state = { ...state, ...more };
  try {
    const { picks, at, sound, motion, kept, look, before } = state,
      mine = before ?? picks.map((p) => p.parts);
    localStorage.setItem(
      KEY,
      JSON.stringify({
        picks: mine,
        at: Math.max(
          0,
          picks.findIndex((p) => p.id === at),
        ),
        sound,
        motion,
        kept,
        look,
      }),
    );
  } catch {
    // see above
  }
  for (const f of ears) f();
}

// ---- undo and redo: pulls of the knife and changes of the palette, in one row ----
const small = typeof navigator !== 'undefined' && 'deviceMemory' in navigator && Number(navigator.deviceMemory) <= 4,
  past = new History((small ? 50 : 130) * 2 ** 20),
  tell = () => set({ undo: past.nextUndo, redo: past.nextRedo });
export function did(d: Deed) {
  past.add(d);
  tell();
}
export function undo() {
  const d = past.undo();
  tell();
  return d?.name ?? null;
}
export function redo() {
  const d = past.redo();
  tell();
  return d?.name ?? null;
}
export function forget(name: (n: string) => boolean) {
  past.forget((d) => name(d.name));
  tell();
}
function change(name: string, to: Pick<State, 'picks' | 'at'>) {
  const from = { picks: state.picks, at: state.at };
  set({ ...to, before: null });
  did({ name, bytes: 400, undo: () => set(from), redo: () => set(to) });
}

// ---- the palette ----
// takes a colour. When the row is full the oldest one makes room
export function take(p: Parts): Swatch {
  const same = state.picks.find((s) => s.parts.join() === p.join());
  if (same) {
    set({ at: same.id });
    return same;
  }
  const s = swatch(p);
  change('a colour taken', { picks: [...state.picks, s].slice(-MOST), at: s.id });
  return s;
}
// off a slab: short. From the row of steps, where the number is written on the button: closer
export const pick = (mix: ArrayLike<number>, seen?: Lab) => take(parts(mix, seen ? 1.8 : 1, seen));
export const choose = (id: number) => set({ at: id });
export function drop(id: number) {
  const i = state.picks.findIndex((p) => p.id === id),
    picks = state.picks.filter((p) => p.id !== id);
  if (i >= 0) change('a colour removed', { picks, at: state.at === id ? (picks[Math.min(i, picks.length - 1)]?.id ?? -1) : state.at });
}
// another recipe for the chosen colour. Changing one of ours makes all of them the visitor's own
export function remix(p: Parts, name = 'a recipe changed') {
  const all = palette(state),
    i = chosen(state),
    s = { ...swatch(p), id: all[i].id };
  change(name, { picks: all.map((v, k) => (k === i ? s : v)), at: s.id });
}
// a palette that came with the address. What the visitor had is put aside, not thrown away
export function borrow(all: Parts[]) {
  const picks = all.map(swatch),
    mine = state.picks.map((p) => p.parts);
  if (mine.map((p) => p.join()).join('/') === all.map((p) => p.join()).join('/')) return;
  set({ picks, at: picks[0].id, before: mine.length ? mine : null });
}
export function giveBack() {
  if (!state.before) return;
  const picks = state.before.map(swatch);
  set({ picks, at: picks[0]?.id ?? -1, before: null });
}
