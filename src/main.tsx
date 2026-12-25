import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { loadSheets } from './ui/kit';
import './styles.css';

void loadSheets().then(() => createRoot(document.getElementById('root')!).render(<App />));
