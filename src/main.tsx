import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootEl = document.getElementById('root');

if (rootEl) {
  try {
    createRoot(rootEl).render(<App />);
  } catch (err) {
    console.error('Failed to mount River Chat:', err);
    rootEl.textContent = 'Unable to load River Chat. Please refresh the page.';
  }
}
