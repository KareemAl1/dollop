import { createRoot } from 'react-dom/client';
import '@fontsource-variable/commissioner/flar.css';
import './style.css';
import type { Engine } from './engine.ts';
import { App } from './page/App.tsx';
import { fromLink } from './palette/link.ts';
import { borrow, load } from './store.ts';

declare global {
  interface Window {
    dollop?: Engine; // the first slab, for the checks
  }
}
load();
const lent = fromLink(location.hash);
if (lent) borrow(lent);
createRoot(document.getElementById('root')!).render(<App />);
