/* =========================================================
   app.js — Entry Point
   ========================================================= */

import { initUI } from './ui.js';

document.addEventListener('DOMContentLoaded', () => {
  initUI();

  // Register lightweight service worker for offline shell support
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration is optional
    });
  }
});
