// Keeps the paint itself in the browser (IndexedDB), square by square, so that a slab is still there after the page was closed. Nothing leaves the computer.
import type { Saved } from './engine.ts';
import type { Tile } from './paint/tiles.ts';

const NAME = 'dollop',
  STORE = 'slab';
type Head = { w: number; h: number; floor: number };
let door: Promise<IDBDatabase> | null = null;
const open = () =>
  (door ??= new Promise((yes, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => yes(r.result);
    r.onerror = () => no(r.error);
  }));
async function work(how: (s: IDBObjectStore) => void): Promise<void> {
  const db = await open();
  return new Promise((yes, no) => {
    const t = db.transaction(STORE, 'readwrite');
    how(t.objectStore(STORE));
    t.oncomplete = () => yes();
    t.onerror = t.onabort = () => no(t.error);
  });
}
// a slab of another size starts a new set of squares
let last = '';
export function keep(head: Head, tiles: Map<number, Tile | null>): Promise<void> {
  const key = `${head.w}x${head.h}`,
    other = key !== last;
  last = key;
  return work((s) => {
    if (other) s.clear();
    s.put(head, 'head');
    for (const [t, d] of tiles)
      if (d) s.put(d, t);
      else s.delete(t);
  });
}
export const forget = () => {
  last = '';
  return work((s) => s.clear());
};
export async function fetchKept(): Promise<Saved | null> {
  const db = await open();
  return new Promise((yes) => {
    const s = db.transaction(STORE).objectStore(STORE),
      keys = s.getAllKeys(),
      all = s.getAll();
    all.onsuccess = () => {
      let head: Head | null = null;
      const tiles = new Map<number, Tile>();
      keys.result.forEach((k, i) => {
        const v: unknown = all.result[i];
        if (k === 'head') head = v as Head;
        else if (typeof k === 'number' && v instanceof Uint16Array) tiles.set(k, v as Tile);
      });
      const h = head as Head | null;
      if (h) last = `${h.w}x${h.h}`;
      yes(h && tiles.size ? { ...h, tiles } : null);
    };
    all.onerror = () => yes(null);
  });
}
