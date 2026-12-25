import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { loadSheets } from './ui/kit';
import { loadAbout } from './lib/about';
import { restore } from './lib/store';
import './styles.css';

void Promise.all([loadSheets(), loadAbout(), restore()]).then(() => createRoot(document.getElementById('root')!).render(<App />));
