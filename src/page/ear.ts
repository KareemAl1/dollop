// One ear for the whole page. A browser lets a page make a sound only after a click, a tap or a key, so it is made on the first of those.
import type { Ear, Noise } from '../engine.ts';
import { LOUD, prepare, Sound } from '../sound/ear.ts';
import { get, set } from '../store.ts';

let sound: Sound | null = null,
  ctx: AudioContext | null = null;
export function wake() {
  if (!sound && get().sound) sound = new Sound((ctx = new AudioContext({ latencyHint: 'interactive' })));
  if (ctx?.state === 'suspended') void ctx.resume();
}
export const warm = () => void setTimeout(prepare, 60);
export const say = (what: Noise, much: number, x: number) => {
  if (sound && get().sound) sound.say(what, much, x);
};
// the slab that is being worked on is the one that is heard
export const hear = (e: Ear) => {
  if (sound && get().sound) sound.hear(e);
};
export function toggleSound() {
  const on = !get().sound;
  set({ sound: on });
  wake();
  if (sound && ctx) sound.out.gain.setTargetAtTime(on ? LOUD : 0, ctx.currentTime, 0.03);
}
