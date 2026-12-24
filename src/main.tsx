import { createRoot } from 'react-dom/client';
import '@fontsource-variable/commissioner/flar.css';
import './style.css';
import { App } from './App.tsx';
import { load } from './store.ts';
load();
createRoot(document.getElementById('root')!).render(<App />);
