import { createRoot } from 'react-dom/client';
import '@fontsource-variable/commissioner/flar.css';
import './style.css';
import type { Engine } from './engine.ts';
import { App } from './page/App.tsx';
import { fromLink } from './palette/link.ts';
import { borrow, get, load, subscribe } from './store.ts';

declare global {
  interface Window {
    dollop?: Engine; // the first slab, for the checks
  }
}
load();
// a palette in the address is shown first. As soon as it is changed or given back the address is the plain one again
const lend = () => {
  const lent = fromLink(location.hash);
  if (!lent) return;
  borrow(lent);
  const { picks } = get(),
    quit = subscribe(() => {
      if (get().picks === picks) return;
      quit();
      history.replaceState(null, '', location.pathname + location.search);
    });
};
lend();
addEventListener('hashchange', lend);
createRoot(document.getElementById('root')!).render(<App />);
