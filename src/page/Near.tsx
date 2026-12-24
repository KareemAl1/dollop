// Puts something heavy into the page only when somebody comes near it.
import { useEffect, useRef, useState, type ReactNode } from 'react';
export function Near({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null),
    [near, setNear] = useState(false);
  useEffect(() => {
    if (near) return;
    const eye = new IntersectionObserver(([v]) => v.isIntersecting && setNear(true), { rootMargin: '500px 0px' });
    eye.observe(ref.current!);
    return () => eye.disconnect();
  }, [near]);
  return (
    <div className={className} ref={ref}>
      {near && children}
    </div>
  );
}
