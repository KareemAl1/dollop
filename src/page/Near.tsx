// Puts something heavy into the page only when somebody comes near it. Until then, and where it cannot run at all, there is something flat in its place.
import { useEffect, useRef, useState, type ReactNode } from 'react';
type Props = { className: string; still: ReactNode; children: (fail: () => void) => ReactNode };
export function Near({ className, still, children }: Props) {
  const ref = useRef<HTMLDivElement>(null),
    [state, setState] = useState<'far' | 'near' | 'failed'>('far');
  useEffect(() => {
    if (state !== 'far') return;
    const eye = new IntersectionObserver(([v]) => v.isIntersecting && setState('near'), { rootMargin: '500px 0px' });
    eye.observe(ref.current!);
    return () => eye.disconnect();
  }, [state]);
  return (
    <div className={className} ref={ref}>
      {state === 'near' ? children(() => setState('failed')) : still}
    </div>
  );
}
