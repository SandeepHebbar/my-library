/* =========================================================
   app.js — Entry Point
   ========================================================= */
import { BookSearchEngine } from './search-engine.js';
import { initUI } from './ui.js';

export const bookSearchEngine = new BookSearchEngine({
  proxyEndpoint: '/api/book-lookup',
  timeoutMs: 7500
});

document.addEventListener('DOMContentLoaded', () => {
  initUI({ searchEngine: bookSearchEngine });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
