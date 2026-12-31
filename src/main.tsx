import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Gracefully skip if blocked by restricted preview/iframe contexts
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
