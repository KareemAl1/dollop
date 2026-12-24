// The whole page as plain HTML, written into index.html by the build: all the words, the colours and the recipes, for a browser without scripts and for
// whoever reads the page before they have arrived.
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './page/App.tsx';

export const still = () => renderToStaticMarkup(<App />);
