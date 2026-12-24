// Switches in the address, for the checks: ?still lays the word at once, ?stop holds the clock, ?look=1 starts with another slab, ?flat is what a browser without WebGL shows.
const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const FLAG = {
  still: q.has('still'),
  stop: q.has('stop'),
  alone: q.has('nodab'), // the knife does nothing by itself
  flat: q.has('flat'), // as if there were no WebGL
  look: Number(q.get('look') ?? 0),
  ratio: Number(q.get('ratio') ?? 0),
};
export const dots = () => Math.min(3, FLAG.ratio || devicePixelRatio);
