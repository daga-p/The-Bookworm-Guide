import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { loadSheets } from './ui/kit';
import { LISTS, isBuiltIn } from './lib/catalogue';
import { refreshFeed } from './lib/feed';
import { refreshShops } from './lib/shops';
import { restore } from './lib/store';
import './styles.css';

void Promise.all([loadSheets(), restore()]).then(() => createRoot(document.getElementById('root')!).render(<App />)).then(() => Promise.all([refreshFeed(LISTS.week, isBuiltIn), refreshShops()]));
