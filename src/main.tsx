import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

const isProdBuild = Boolean((import.meta as ImportMeta & { env?: { PROD?: boolean } }).env?.PROD);

if (isProdBuild && 'serviceWorker' in navigator) {
  let lastSwCheckAt = 0;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        lastSwCheckAt = Date.now();
        registration.update().catch(() => undefined);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && Date.now() - lastSwCheckAt > 30000) {
            lastSwCheckAt = Date.now();
            registration.update().catch(() => undefined);
          }
        });
      })
      .catch(() => undefined);
  });
}
