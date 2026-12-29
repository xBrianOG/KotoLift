import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Notifications are requested only after an explicit learner action in Settings.

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(console.error);
  });
}

// Hide web splash once app loads
window.addEventListener('load', () => {
  const splash = document.getElementById('web-splash');
  if (splash) splash.style.display = 'none';
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
