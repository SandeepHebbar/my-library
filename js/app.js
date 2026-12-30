/* =========================================================
   app.js — Entry Point
   ========================================================= */
import { configureMetadataLookup } from './metadata.js';
import { initUI } from './ui.js';

document.addEventListener('DOMContentLoaded', () => {
  // Points to the Vercel serverless function at my-library/api/book-lookup.js
  configureMetadataLookup({
    webSearchEndpoint: '/api/book-lookup'
  });

  initUI();

  // Register lightweight service worker for offline shell support
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration is optional
    });
  }
});
