import { useEffect, useState, useSyncExternalStore } from 'react';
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
// copies, and says what came of it
export async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
