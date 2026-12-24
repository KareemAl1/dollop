import { Engine } from './engine.ts';
import { LOOKS } from './paint/looks.ts';
const q = new URLSearchParams(location.search),
  e = new Engine(document.querySelector('canvas')!);
e.look = LOOKS[+(q.get('look') || 0)];
e.fit(innerWidth, innerHeight, devicePixelRatio);
(window as any).took = e.layAll();
(window as any).dollop = e;
