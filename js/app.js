/* =========================================================
   app.js — Entry Point
   ========================================================= */
/*import { configureMetadata } from './metadata.js';*/
import { initUI } from './ui.js';

document.addEventListener('DOMContentLoaded', () => {
  /*configureMetadata({
    googleBooksApiKey: '', // Optional; leave blank if you don't want to expose a key in static JS
    country: 'IN',
    searchProxyUrl: '' // Leave empty for pure client-side JS
  });*/
  initUI();

  // Register lightweight service worker for offline shell support
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration is optional
    });
  }
});
