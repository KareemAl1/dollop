// The colour that was taken, as a flat paint chip right at the knife. After a moment it goes up or down into the row.
import { useEffect, useRef, useState } from 'react';
import { get } from '../store.ts';
import type { Taken } from './Slab.tsx';

export function Chip({ taken: { swatch, x, y } }: { taken: Taken }) {
  const ref = useRef<HTMLDivElement>(null),
    [gone, setGone] = useState(false);
  useEffect(() => {
    const el = ref.current!,
      home = el.offsetParent!.getBoundingClientRect(),
      r = el.getBoundingClientRect(),
      // beside the knife, and never outside the slab
      left = x + 26 + r.width > home.width - 8 ? x - 26 - r.width : x + 26,
      top = Math.max(8, Math.min(home.height - r.height - 8, y - r.height * 0.62));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    let run: Animation | null = null;
    const t = setTimeout(() => {
      const goal = document.querySelector(`[data-swatch="${swatch.id}"]`)?.getBoundingClientRect();
      if (!get().motion || !goal) return setGone(true);
      const a = el.getBoundingClientRect();
      run = el.animate(
        [
          { transform: 'none' },
          {
            transform: `translate(${goal.left + goal.width / 2 - a.left - a.width / 2}px, ${goal.top + goal.height / 2 - a.top - a.height / 2}px) scale(.3)`,
            opacity: 1,
          },
        ],
        { duration: 420, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' },
      );
      run.finished.then(() => setGone(true)).catch(() => null);
    }, 1500);
    return () => {
      clearTimeout(t);
      run?.cancel();
    };
  }, [swatch.id, x, y]);
  if (gone) return null;
  return (
    <div className="chip" ref={ref} aria-hidden="true">
      <i style={{ background: swatch.colour.hex }} />
      <b>{swatch.colour.hex}</b>
    </div>
  );
}
