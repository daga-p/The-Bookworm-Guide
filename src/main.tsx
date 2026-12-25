import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { loadSheets } from './ui/kit';
import { loadAbout } from './lib/about';
import './styles.css';

void Promise.all([loadSheets(), loadAbout()]).then(() => createRoot(document.getElementById('root')!).render(<App />));
