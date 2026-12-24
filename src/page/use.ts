import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { get, subscribe, type State } from '../store.ts';

export const useStore = (): State => useSyncExternalStore(subscribe, get, get);
// true for a while after it was told so
export function useFlash(ms: number): [boolean, () => void] {
  const [n, set] = useState(0);
  useEffect(() => {
    if (!n) return;
    const t = setTimeout(() => set(0), ms);
    return () => clearTimeout(t);
  }, [n, ms]);
  return [n > 0, () => set((v) => v + 1)];
}
// The first change at once, and the next no sooner than this. A slab that is laid anew shows bare stone for a moment: with a key held down it would flash
export function useSteady<T>(value: T, ms = 340): T {
  const [now, set] = useState(value),
    last = useRef(0);
  useEffect(() => {
    if (value === now) return;
    const t = setTimeout(
      () => {
        last.current = performance.now();
        set(value);
      },
      last.current + ms - performance.now(),
    );
    return () => clearTimeout(t);
  }, [value, now, ms]);
  return now;
}
// copies, and says what came of it
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
// hands the visitor a file, made here in the page
export function save(what: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(what);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
