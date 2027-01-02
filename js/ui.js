/* =========================================================
   ui.js — All Views, Modals, Interactions & Notifications
   ========================================================= */

import {
  store,
  COLLECTION_TYPES,
  SHELF_COLORS,
  getTypeMeta,
  compressImageFile,
  formatBytes,
  getTheme,
  applyTheme
} from './store.js';

import {
  LANGUAGES,
  getLanguageDisplay,
  isValidIsbn,
  buildWebFallbackLinks,
  searchByIsbn,
  searchByTitle,
  enrichItemDetails,
  setSearchEngine
} from './metadata.js';

import { IsbnScanner } from './scanner.js';

/* ---------- Safe HTML Escaping ---------- */
function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/* ---------- Icons ---------- */
const ICONS = {
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>`,
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
  grid: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  list: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>`,
  barcode: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" y1="8" x2="7" y2="16"/><line x1="11" y1="8" x2="11" y2="16"/><line x1="14" y1="8" x2="14" y2="16"/><line x1="17" y1="8" x2="17" y2="16"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  download: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
  arrowRight: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  disc: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>`,
  gamepad: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="4"/><line x1="6" y1="12" x2="10" y2="12"/><line x1="8" y1="10" x2="8" y2="14"/><circle cx="15" cy="11" r="1"/><circle cx="18" cy="13" r="1"/></svg>`,
  shelf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5h16"/><path d="M5 19.5V6a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v13.5"/><path d="M10 19.5V9a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v10.5"/><path d="M15.5 19.5L18 6.5a1 1 0 0 1 1.2-.8l1.6.4a1 1 0 0 1 .7 1.2L19 19.5"/></svg>`,
  sparkles: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.2L19 10l-5.1 1.8L12 17l-1.9-5.2L5 10l5.1-1.8z"/><path d="M19 3v4"/><path d="M21 5h-4"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`
};

function getTypeIcon(typeId) {
  if (typeId === 'media') return ICONS.disc;
  if (typeId === 'games') return ICONS.gamepad;
  return ICONS.book;
}

/* ---------- UI State ---------- */
const uiState = {
  route: 'home',
  activeCollectionId: null,
  homeQuery: '',
  colQuery: '',
  colLangFilter: '',
  colGenreFilter: '',
  colFreeOnly: false,
  colSort: 'newest',
  colViewMode: 'grid'
};

const activeScanner = new IsbnScanner();
let modalRoot = null;
let appMain = null;
let toastContainer = null;

/* ---------- Toast ---------- */
export function showToast(message, type = 'info', duration = 3200) {
  if (!toastContainer) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 180ms ease, transform 180ms ease';
    setTimeout(() => el.remove(), 200);
  }, duration);
}

/* ---------- Theme Sync ---------- */
function syncThemeIcon() {
  const theme = getTheme();
  const moon = document.getElementById('icon-theme-moon');
  const sun = document.getElementById('icon-theme-sun');
  if (!moon || !sun) return;
  if (theme === 'dark') {
    moon.classList.add('hidden');
    sun.classList.remove('hidden');
  } else {
    sun.classList.add('hidden');
    moon.classList.remove('hidden');
  }
}

/* ---------- Modal Helpers ---------- */
function closeModal() {
  activeScanner.stop();
  if (modalRoot) {
    modalRoot.innerHTML = '';
  }
  document.body.style.overflow = '';
}

function openModal(html, { onClose = null } = {}) {
  closeModal();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = html;
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeModal();
      onClose?.();
    }
  });
  modalRoot.appendChild(backdrop);
  document.body.style.overflow = 'hidden';

  const handleEsc = (e) => {
    if (e.key === 'Escape' && modalRoot.contains(backdrop)) {
      document.removeEventListener('keydown', handleEsc);
      closeModal();
      onClose?.();
    }
  };
  document.addEventListener('keydown', handleEsc);
  return backdrop;
}

function openConfirmModal({ title, message, confirmText = 'Delete', danger = true, onConfirm }) {
  const backdrop = openModal(`
    <div class="modal modal-sm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
      <div class="modal-header">
        <h3 class="modal-title" id="confirm-title">${esc(title)}</h3>
        <button type="button" class="btn-icon btn-icon-sm" data-action="close" aria-label="Close">${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <p style="margin:0;color:var(--text-secondary);line-height:1.58;">${esc(message)}</p>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-action="close">Cancel</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="btn-confirm-ok">${esc(confirmText)}</button>
      </div>
    </div>
  `);

  backdrop.querySelectorAll('[data-action="close"]').forEach((btn) =>
    btn.addEventListener('click', closeModal)
  );
  backdrop.querySelector('#btn-confirm-ok').addEventListener('click', () => {
    closeModal();
    onConfirm?.();
  });
}

/* ---------- Navigation ---------- */
function goHome() {
  uiState.route = 'home';
  uiState.activeCollectionId = null;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openCollection(id) {
  if (!store.getCollection(id)) return goHome();
  uiState.route = 'collection';
  uiState.activeCollectionId = id;
  uiState.colQuery = '';
  uiState.colLangFilter = '';
  uiState.colGenreFilter = '';
  uiState.colFreeOnly = false;
  uiState.colSort = 'newest';
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- Render Root ---------- */
export function render() {
  if (!appMain) return;
  if (uiState.route === 'collection' && uiState.activeCollectionId) {
    const col = store.getCollection(uiState.activeCollectionId);
    if (col) {
      renderCollectionView(col);
      return;
    }
    uiState.route = 'home';
  }
  renderHomeView();
}

/* =========================================================
   HOME VIEW
   ========================================================= */
function renderHomeView() {
  const collections = store.getCollections();
  const allItems = store.getItems();
  const totalItems = allItems.length;

  if (collections.length === 0) {
    appMain.innerHTML = `
      <section class="view-enter">
        <div class="empty-state" style="margin-top:3rem;">
          <div class="empty-illustration">${ICONS.shelf}</div>
          <h1 class="empty-title">Start your personal library</h1>
          <p class="empty-desc">
            Create collections for your books, CDs/DVDs, games, or comics. Scan an ISBN barcode, search in any language including Kannada, and keep free Archive.org links right beside each item.
          </p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary btn-lg" id="btn-empty-create-col">
              ${ICONS.plus} Create Collection
            </button>
            <button type="button" class="btn btn-secondary btn-lg" id="btn-empty-restore">
              ${ICONS.upload} Restore Backup
            </button>
          </div>
          <div class="quick-type-pills" aria-label="Quick collection templates">
            <button type="button" class="quick-pill" data-quick-type="books" data-quick-name="Books">+ Books</button>
            <button type="button" class="quick-pill" data-quick-type="books" data-quick-name="Kannada Books">+ Kannada Books</button>
            <button type="button" class="quick-pill" data-quick-type="media" data-quick-name="CD / DVD">+ CD / DVD</button>
            <button type="button" class="quick-pill" data-quick-type="games" data-quick-name="Games">+ Games</button>
          </div>
        </div>
      </section>
    `;

    appMain.querySelector('#btn-empty-create-col').addEventListener('click', () => openCollectionModal());
    appMain.querySelector('#btn-empty-restore').addEventListener('click', () => openBackupModal());
    appMain.querySelectorAll('.quick-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        openCollectionModal({
          presetName: pill.dataset.quickName,
          presetType: pill.dataset.quickType
        });
      });
    });
    return;
  }

  const query = uiState.homeQuery.trim().toLowerCase();
  const matchingItems = query
    ? allItems.filter((item) => {
        const hay = [item.title, item.author, item.language, item.genre, item.publisher, item.isbn]
          .join(' ')
          .toLowerCase();
        return hay.includes(query);
      })
    : [];

  const filteredCollections = query
    ? collections.filter((c) => c.name.toLowerCase().includes(query) || c.description.toLowerCase().includes(query) || getTypeMeta(c.type).label.toLowerCase().includes(query))
    : collections;

  const colMap = new Map(collections.map((c) => [c.id, c]));

  appMain.innerHTML = `
    <section class="view-enter">
      <div class="home-hero">
        <div>
          <h1 class="home-title">Your Collections</h1>
          <p class="home-subtitle">
            ${collections.length} ${collections.length === 1 ? 'collection' : 'collections'} &middot; ${totalItems} ${totalItems === 1 ? 'item' : 'items'} stored locally on this device
          </p>
        </div>
        <button type="button" class="btn btn-primary" id="btn-new-collection">
          ${ICONS.plus} New Collection
        </button>
      </div>

      <div class="home-toolbar">
        <div class="search-box">
          ${ICONS.search}
          <input type="search" id="home-search-input" placeholder="Search collections or items across your library…" value="${esc(uiState.homeQuery)}" aria-label="Search library" />
          ${uiState.homeQuery ? `<button type="button" class="search-clear" id="home-search-clear" aria-label="Clear search">${ICONS.close}</button>` : ''}
        </div>
      </div>

      ${query && matchingItems.length > 0 ? `
        <div class="global-results">
          <div class="global-results-header">
            <span><strong>${matchingItems.length}</strong> matching ${matchingItems.length === 1 ? 'item' : 'items'} across your collections</span>
          </div>
          <div class="global-results-list">
            ${matchingItems.slice(0, 8).map((item) => {
              const col = colMap.get(item.collectionId);
              return `
                <button type="button" class="mini-item-row" data-open-item="${esc(item.id)}">
                  ${item.thumbnail
                    ? `<img class="mini-cover" src="${esc(item.thumbnail)}" alt="" loading="lazy" />`
                    : `<div class="mini-cover" style="background:${esc(col?.color || '#2A4A3E')};color:#fff;">${esc((item.title || '?').slice(0, 1).toUpperCase())}</div>`
                  }
                  <div class="mini-meta">
                    <div class="mini-title">${esc(item.title || 'Untitled')}</div>
                    <div class="mini-sub">${esc(item.author || col?.name || '')}${item.author && col ? ` · ${esc(col.name)}` : ''}</div>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <div class="collections-grid">
        ${filteredCollections.map((col) => {
          const items = store.getItems(col.id);
          const typeMeta = getTypeMeta(col.type);
          const previews = items.slice(0, 3);
          return `
            <article class="collection-card" style="--shelf-color:${esc(col.color)};" data-open-col="${esc(col.id)}" tabindex="0" role="button" aria-label="Open collection ${esc(col.name)}">
              <div class="collection-shelf-visual">
                <span class="collection-type-chip">${esc(typeMeta.label)}</span>
                <div class="collection-card-actions">
                  <button type="button" class="btn-icon btn-icon-sm" data-edit-col="${esc(col.id)}" title="Edit collection" aria-label="Edit ${esc(col.name)}">${ICONS.edit}</button>
                  <button type="button" class="btn-icon btn-icon-sm" data-delete-col="${esc(col.id)}" title="Delete collection" aria-label="Delete ${esc(col.name)}" style="color:var(--danger);">${ICONS.trash}</button>
                </div>
                ${previews.length > 0
                  ? previews.map((p) => `
                      <div class="shelf-preview-book" style="background:${esc(col.color)};">
                        ${p.thumbnail
                          ? `<img src="${esc(p.thumbnail)}" alt="" loading="lazy" />`
                          : `<span>${esc((p.title || '').slice(0, 26))}</span>`
                        }
                      </div>
                    `).join('')
                  : `<div class="shelf-empty-icon">${getTypeIcon(col.type)}</div>`
                }
              </div>
              <div class="collection-body">
                <h2 class="collection-name">${esc(col.name)}</h2>
                <p class="collection-desc">${col.description ? esc(col.description) : 'No description added yet.'}</p>
                <div class="collection-footer">
                  <span class="collection-count">${items.length} ${items.length === 1 ? 'item' : 'items'}</span>
                  <span class="collection-arrow">Open ${ICONS.arrowRight}</span>
                </div>
              </div>
            </article>
          `;
        }).join('')}
      </div>

      ${query && filteredCollections.length === 0 && matchingItems.length === 0 ? `
        <div class="empty-state" style="margin-top:1.5rem;padding:2.5rem 1.25rem;">
          <p class="empty-desc" style="margin-bottom:0;">No collections or items matched “${esc(uiState.homeQuery)}”.</p>
        </div>
      ` : ''}
    </section>
  `;

  appMain.querySelector('#btn-new-collection')?.addEventListener('click', () => openCollectionModal());

  const searchInput = appMain.querySelector('#home-search-input');
  searchInput?.addEventListener('input', (e) => {
    uiState.homeQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderHomeView();
    const next = appMain.querySelector('#home-search-input');
    if (next) {
      next.focus();
      next.setSelectionRange(pos, pos);
    }
  });
  appMain.querySelector('#home-search-clear')?.addEventListener('click', () => {
    uiState.homeQuery = '';
    renderHomeView();
  });

  appMain.querySelectorAll('[data-open-item]').forEach((el) => {
    el.addEventListener('click', () => openItemDetailModal(el.dataset.openItem));
  });

  appMain.querySelectorAll('[data-open-col]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-edit-col]') || e.target.closest('[data-delete-col]')) return;
      openCollection(card.dataset.openCol);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openCollection(card.dataset.openCol);
      }
    });
  });

  appMain.querySelectorAll('[data-edit-col]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openCollectionModal({ collection: store.getCollection(btn.dataset.editCol) });
    });
  });

  appMain.querySelectorAll('[data-delete-col]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      confirmDeleteCollection(btn.dataset.deleteCol);
    });
  });
}

function confirmDeleteCollection(colId) {
  const col = store.getCollection(colId);
  if (!col) return;
  const count = store.getItems(colId).length;
  openConfirmModal({
    title: `Delete “${col.name}”?`,
    message: count > 0
      ? `This will permanently remove this collection and all ${count} ${count === 1 ? 'item' : 'items'} inside it from your local library.`
      : 'This empty collection will be permanently removed from your local library.',
    confirmText: 'Delete Collection',
    onConfirm: () => {
      const res = store.deleteCollection(colId);
      if (res.ok) {
        showToast(`Deleted “${col.name}”.`);
        if (uiState.activeCollectionId === colId) goHome();
        else render();
      } else {
        showToast(res.error, 'error');
      }
    }
  });
}

/* =========================================================
   COLLECTION VIEW
   ========================================================= */
function renderCollectionView(col) {
  const typeMeta = getTypeMeta(col.type);
  const allItems = store.getItems(col.id);

  const languages = [...new Set(allItems.map((i) => i.language).filter(Boolean))].sort();
  const genres = [...new Set(
    allItems.flatMap((i) => String(i.genre || '').split(',').map((g) => g.trim()).filter(Boolean))
  )].sort();

  const q = uiState.colQuery.trim().toLowerCase();
  let items = allItems.filter((item) => {
    if (uiState.colLangFilter && item.language !== uiState.colLangFilter) return false;
    if (uiState.colGenreFilter && !item.genre.toLowerCase().includes(uiState.colGenreFilter.toLowerCase())) return false;
    if (uiState.colFreeOnly && !item.resourceLinks.some((l) => l.isFree)) return false;
    if (q) {
      const hay = [item.title, item.author, item.language, item.genre, item.publisher, item.year, item.isbn, item.summary]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  items.sort((a, b) => {
    switch (uiState.colSort) {
      case 'title': return (a.title || '').localeCompare(b.title || '');
      case 'author': return (a.author || '').localeCompare(b.author || '');
      case 'year-desc': return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
      case 'year-asc': return (parseInt(a.year, 10) || 9999) - (parseInt(b.year, 10) || 9999);
      case 'language': return (a.language || 'zzz').localeCompare(b.language || 'zzz');
      default: return new Date(b.createdAt) - new Date(a.createdAt);
    }
  });

  appMain.innerHTML = `
    <section class="view-enter">
      <button type="button" class="breadcrumb" id="btn-back-home">
        ${ICONS.back} All Collections
      </button>

      <div class="collection-hero">
        <div class="collection-hero-main">
          <div class="collection-hero-meta" style="--shelf-color:${esc(col.color)};">
            <span class="badge badge-shelf">${esc(typeMeta.label)}</span>
            <span class="badge">${allItems.length} ${allItems.length === 1 ? 'item' : 'items'}</span>
          </div>
          <h1 class="collection-hero-title">${esc(col.name)}</h1>
          ${col.description ? `<p class="collection-hero-desc">${esc(col.description)}</p>` : ''}
        </div>
        <div class="collection-hero-actions">
          <button type="button" class="btn btn-primary" id="btn-add-item">
            ${ICONS.plus} Add Item
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="btn-edit-active-col" title="Edit collection">
            ${ICONS.edit} <span class="btn-label-hide-sm">Edit</span>
          </button>
          <button type="button" class="btn btn-danger-ghost btn-sm" id="btn-delete-active-col" title="Delete collection">
            ${ICONS.trash} <span class="btn-label-hide-sm">Delete</span>
          </button>
        </div>
      </div>

      ${allItems.length === 0 ? `
        <div class="empty-state">
          <div class="empty-illustration" style="color:${esc(col.color)};">${getTypeIcon(col.type)}</div>
          <h2 class="empty-title">This shelf is ready for its first item</h2>
          <p class="empty-desc">
            Add items by scanning an ISBN barcode, searching by ISBN or title (in Kannada, English, or any language), or typing details manually.
          </p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" id="btn-empty-add-item">${ICONS.plus} Add Item</button>
            <button type="button" class="btn btn-secondary" id="btn-empty-scan-item">${ICONS.barcode} Scan ISBN</button>
          </div>
        </div>
      ` : `
        <div class="filter-bar">
          <div class="search-box" style="max-width:300px;">
            ${ICONS.search}
            <input type="search" id="col-search-input" placeholder="Search in ${esc(col.name)}…" value="${esc(uiState.colQuery)}" aria-label="Search within collection" />
            ${uiState.colQuery ? `<button type="button" class="search-clear" id="col-search-clear" aria-label="Clear search">${ICONS.close}</button>` : ''}
          </div>

          ${languages.length > 0 ? `
            <select class="filter-select" id="col-lang-filter" aria-label="Filter by language">
              <option value="">All languages</option>
              ${languages.map((l) => `<option value="${esc(l)}" ${uiState.colLangFilter === l ? 'selected' : ''}>${esc(l)}</option>`).join('')}
            </select>
          ` : ''}

          ${genres.length > 0 ? `
            <select class="filter-select" id="col-genre-filter" aria-label="Filter by genre">
              <option value="">All genres</option>
              ${genres.map((g) => `<option value="${esc(g)}" ${uiState.colGenreFilter === g ? 'selected' : ''}>${esc(g)}</option>`).join('')}
            </select>
          ` : ''}

          <button type="button" class="toggle-chip ${uiState.colFreeOnly ? 'active' : ''}" id="col-free-toggle">
            Free online
          </button>

          <select class="filter-select" id="col-sort-select" aria-label="Sort items">
            <option value="newest" ${uiState.colSort === 'newest' ? 'selected' : ''}>Recently added</option>
            <option value="title" ${uiState.colSort === 'title' ? 'selected' : ''}>Title A–Z</option>
            <option value="author" ${uiState.colSort === 'author' ? 'selected' : ''}>${esc(typeMeta.authorLabel)} A–Z</option>
            <option value="year-desc" ${uiState.colSort === 'year-desc' ? 'selected' : ''}>Newest year</option>
            <option value="year-asc" ${uiState.colSort === 'year-asc' ? 'selected' : ''}>Oldest year</option>
            <option value="language" ${uiState.colSort === 'language' ? 'selected' : ''}>Language</option>
          </select>

          <div class="view-toggle" role="group" aria-label="View layout">
            <button type="button" class="${uiState.colViewMode === 'grid' ? 'active' : ''}" data-view="grid" title="Grid view" aria-label="Grid view">${ICONS.grid}</button>
            <button type="button" class="${uiState.colViewMode === 'list' ? 'active' : ''}" data-view="list" title="List view" aria-label="List view">${ICONS.list}</button>
          </div>
        </div>

        ${items.length === 0 ? `
          <div class="empty-state" style="padding:2.5rem 1.25rem;">
            <p class="empty-desc" style="margin-bottom:1rem;">No items match your current search or filters.</p>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-reset-filters">Clear filters</button>
          </div>
        ` : uiState.colViewMode === 'grid' ? `
          <div class="items-grid">
            ${items.map((item) => {
              const hasFree = item.resourceLinks.some((l) => l.isFree);
              return `
                <article class="item-card" data-open-item="${esc(item.id)}" tabindex="0" role="button" aria-label="Open ${esc(item.title || 'item')}">
                  <div class="item-cover-wrap">
                    ${hasFree ? `<span class="cover-free-ribbon">Free Online</span>` : ''}
                    ${item.thumbnail
                      ? `<img src="${esc(item.thumbnail)}" alt="${esc(item.title)}" loading="lazy" />`
                      : `<div class="cover-placeholder" style="--cover-tint:${esc(col.color)};">
                           <div class="cover-placeholder-title">${esc(item.title || 'Untitled')}</div>
                           ${item.author ? `<div class="cover-placeholder-author">${esc(item.author)}</div>` : ''}
                         </div>`
                    }
                  </div>
                  <div class="item-card-body">
                    <h3 class="item-card-title">${esc(item.title || 'Untitled')}</h3>
                    ${item.author ? `<p class="item-card-author">${esc(item.author)}</p>` : ''}
                    <div class="item-card-meta">
                      ${item.language ? `<span class="item-card-lang">${esc(item.language)}</span>` : '<span></span>'}
                      <span>${esc(item.year || item.mrp || '')}</span>
                    </div>
                  </div>
                </article>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="items-list">
            ${items.map((item) => {
              const hasFree = item.resourceLinks.some((l) => l.isFree);
              return `
                <div class="item-row" data-open-item="${esc(item.id)}">
                  <div class="item-row-cover" style="${item.thumbnail ? '' : `background:${esc(col.color)};`}">
                    ${item.thumbnail
                      ? `<img src="${esc(item.thumbnail)}" alt="" loading="lazy" />`
                      : esc((item.title || '?').slice(0, 1).toUpperCase())
                    }
                  </div>
                  <div style="min-width:0;" role="button" tabindex="0" aria-label="View details for ${esc(item.title || 'Untitled')}">
                    <div class="item-row-title">${esc(item.title || 'Untitled')}</div>
                    <div class="item-row-sub">${esc(item.author || '')}${item.author && item.publisher ? ' · ' : ''}${esc(item.publisher || '')}</div>
                  </div>
                  <div class="item-row-cell item-row-hide-sm">
                    ${item.language ? `<span class="badge">${esc(item.language)}</span>` : ''}
                  </div>
                  <div class="item-row-cell item-row-hide-sm">
                    ${esc(item.year || '')}
                  </div>
                  <div class="item-row-cell item-row-hide-sm">
                    ${hasFree ? `<span class="badge badge-free">Free</span>` : esc(item.mrp || '')}
                  </div>
                  <div class="item-row-actions">
                    <button type="button" class="btn-icon btn-icon-sm" data-quick-edit="${esc(item.id)}" title="Edit item" aria-label="Edit ${esc(item.title)}">${ICONS.edit}</button>
                    <button type="button" class="btn-icon btn-icon-sm" data-quick-delete="${esc(item.id)}" title="Delete item" aria-label="Delete ${esc(item.title)}" style="color:var(--danger);">${ICONS.trash}</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      `}
    </section>
  `;

  appMain.querySelector('#btn-back-home')?.addEventListener('click', goHome);
  appMain.querySelector('#btn-add-item')?.addEventListener('click', () => openItemFormModal({ collectionId: col.id }));
  appMain.querySelector('#btn-empty-add-item')?.addEventListener('click', () => openItemFormModal({ collectionId: col.id }));
  appMain.querySelector('#btn-empty-scan-item')?.addEventListener('click', () => openItemFormModal({ collectionId: col.id, initialLookupTab: 'scan' }));
  appMain.querySelector('#btn-edit-active-col')?.addEventListener('click', () => openCollectionModal({ collection: col }));
  appMain.querySelector('#btn-delete-active-col')?.addEventListener('click', () => confirmDeleteCollection(col.id));

  const searchInput = appMain.querySelector('#col-search-input');
  searchInput?.addEventListener('input', (e) => {
    uiState.colQuery = e.target.value;
    const pos = e.target.selectionStart;
    renderCollectionView(col);
    const next = appMain.querySelector('#col-search-input');
    if (next) {
      next.focus();
      next.setSelectionRange(pos, pos);
    }
  });
  appMain.querySelector('#col-search-clear')?.addEventListener('click', () => {
    uiState.colQuery = '';
    renderCollectionView(col);
  });
  appMain.querySelector('#col-lang-filter')?.addEventListener('change', (e) => {
    uiState.colLangFilter = e.target.value;
    renderCollectionView(col);
  });
  appMain.querySelector('#col-genre-filter')?.addEventListener('change', (e) => {
    uiState.colGenreFilter = e.target.value;
    renderCollectionView(col);
  });
  appMain.querySelector('#col-free-toggle')?.addEventListener('click', () => {
    uiState.colFreeOnly = !uiState.colFreeOnly;
    renderCollectionView(col);
  });
  appMain.querySelector('#col-sort-select')?.addEventListener('change', (e) => {
    uiState.colSort = e.target.value;
    renderCollectionView(col);
  });
  appMain.querySelector('#btn-reset-filters')?.addEventListener('click', () => {
    uiState.colQuery = '';
    uiState.colLangFilter = '';
    uiState.colGenreFilter = '';
    uiState.colFreeOnly = false;
    renderCollectionView(col);
  });
  appMain.querySelectorAll('[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.colViewMode = btn.dataset.view;
      renderCollectionView(col);
    });
  });

  appMain.querySelectorAll('[data-open-item]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-quick-edit]') || e.target.closest('[data-quick-delete]')) return;
      openItemDetailModal(card.dataset.openItem);
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openItemDetailModal(card.dataset.openItem);
      }
    });
  });

  appMain.querySelectorAll('[data-quick-edit]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const item = store.getItem(btn.dataset.quickEdit);
      if (item) openItemFormModal({ collectionId: item.collectionId, item });
    });
  });

  appMain.querySelectorAll('[data-quick-delete]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      confirmDeleteItem(btn.dataset.quickDelete);
    });
  });
}

function confirmDeleteItem(itemId, afterDelete = null) {
  const item = store.getItem(itemId);
  if (!item) return;
  openConfirmModal({
    title: `Delete “${item.title || 'this item'}”?`,
    message: 'This item will be permanently removed from your collection.',
    confirmText: 'Delete Item',
    onConfirm: () => {
      const res = store.deleteItem(itemId);
      if (res.ok) {
        showToast(`Deleted “${item.title || 'item'}”.`);
        afterDelete?.();
        render();
      } else {
        showToast(res.error, 'error');
      }
    }
  });
}

/* =========================================================
   COLLECTION CREATE / EDIT MODAL
   ========================================================= */
function openCollectionModal({ collection = null, presetName = '', presetType = 'books' } = {}) {
  const isEdit = Boolean(collection);
  const initialType = collection?.type || presetType;
  let selectedColor = collection?.color || getTypeMeta(initialType).defaultColor;

  const backdrop = openModal(`
    <div class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="col-modal-title">
      <div class="modal-header">
        <h3 class="modal-title" id="col-modal-title">${isEdit ? 'Edit Collection' : 'New Collection'}</h3>
        <button type="button" class="btn-icon btn-icon-sm" data-action="close" aria-label="Close">${ICONS.close}</button>
      </div>
      <form id="collection-form" class="modal-body form-stack">
        <div class="field">
          <label for="col-name-input">Collection name *</label>
          <input type="text" id="col-name-input" required placeholder="e.g., Books, Kannada Literature, Retro Games" value="${esc(collection?.name || presetName)}" autofocus />
        </div>

        <div class="field">
          <label for="col-type-select">Category</label>
          <select id="col-type-select">
            ${COLLECTION_TYPES.map((t) => `<option value="${t.id}" ${initialType === t.id ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label for="col-desc-input">Description (optional)</label>
          <textarea id="col-desc-input" rows="2" placeholder="A short note about what lives on this shelf…">${esc(collection?.description || '')}</textarea>
        </div>

        <div class="field">
          <label>Shelf color</label>
          <div class="color-swatches" id="col-color-swatches">
            ${SHELF_COLORS.map((c) => `
              <button type="button" class="color-swatch ${selectedColor.toLowerCase() === c.value.toLowerCase() ? 'selected' : ''}" data-color="${c.value}" style="background:${c.value};" title="${c.name}" aria-label="${c.name}"></button>
            `).join('')}
          </div>
        </div>
      </form>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-action="close">Cancel</button>
        <button type="submit" form="collection-form" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Collection'}</button>
      </div>
    </div>
  `);

  backdrop.querySelectorAll('[data-action="close"]').forEach((btn) => btn.addEventListener('click', closeModal));

  const swatches = backdrop.querySelectorAll('.color-swatch');
  swatches.forEach((sw) => {
    sw.addEventListener('click', () => {
      swatches.forEach((x) => x.classList.remove('selected'));
      sw.classList.add('selected');
      selectedColor = sw.dataset.color;
    });
  });

  backdrop.querySelector('#col-type-select').addEventListener('change', (e) => {
    if (!isEdit) {
      const def = getTypeMeta(e.target.value).defaultColor;
      selectedColor = def;
      swatches.forEach((x) => x.classList.toggle('selected', x.dataset.color.toLowerCase() === def.toLowerCase()));
    }
  });

  backdrop.querySelector('#collection-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = backdrop.querySelector('#col-name-input').value.trim();
    if (!name) return;
    const type = backdrop.querySelector('#col-type-select').value;
    const description = backdrop.querySelector('#col-desc-input').value.trim();

    if (isEdit) {
      const res = store.updateCollection(collection.id, { name, type, description, color: selectedColor });
      if (res.ok) {
        showToast('Collection updated.', 'success');
        closeModal();
        render();
      } else {
        showToast(res.error, 'error');
      }
    } else {
      const res = store.createCollection({ name, type, description, color: selectedColor });
      if (res.ok) {
        showToast(`Created “${name}”.`, 'success');
        closeModal();
        render();
      } else {
        showToast(res.error, 'error');
      }
    }
  });
}

/* =========================================================
   ITEM DETAIL MODAL
   ========================================================= */
function openItemDetailModal(itemId) {
  const item = store.getItem(itemId);
  if (!item) return;
  const col = store.getCollection(item.collectionId);
  const typeMeta = getTypeMeta(col?.type || 'books');

  const specs = [
    { label: 'Language', value: item.language ? getLanguageDisplay(item.language) : '' },
    { label: 'Genre', value: item.genre },
    { label: 'Year', value: item.year },
    { label: typeMeta.pagesLabel, value: item.pages },
    { label: 'Publisher', value: item.publisher },
    { label: 'MRP', value: item.mrp },
    { label: 'ISBN', value: item.isbn }
  ].filter((s) => s.value);

  const backdrop = openModal(`
    <div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="detail-item-title">
      <div class="modal-header">
        <span class="badge">${esc(col?.name || 'Collection')}</span>
        <button type="button" class="btn-icon btn-icon-sm" data-action="close" aria-label="Close">${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <div class="detail-layout">
          <div class="detail-cover-col">
            <div class="detail-cover">
              ${item.thumbnail
                ? `<img src="${esc(item.thumbnail)}" alt="${esc(item.title)}" />`
                : `<div class="cover-placeholder" style="--cover-tint:${esc(col?.color || '#2A4A3E')};border-radius:0;">
                     <div class="cover-placeholder-title">${esc(item.title || 'Untitled')}</div>
                     ${item.author ? `<div class="cover-placeholder-author">${esc(item.author)}</div>` : ''}
                   </div>`
              }
            </div>
            <label class="btn btn-secondary btn-sm detail-cover-action" style="cursor:pointer;">
              ${ICONS.camera} Update Cover
              <input type="file" accept="image/*" id="detail-quick-cover-input" class="hidden" />
            </label>
          </div>

          <div style="min-width:0;">
            <h2 class="detail-title" id="detail-item-title">${esc(item.title || 'Untitled')}</h2>
            ${item.author ? `<p class="detail-author">${esc(item.author)}</p>` : ''}

            <div class="detail-badges">
              ${item.language ? `<span class="badge badge-accent">${esc(item.language)}</span>` : ''}
              ${item.resourceLinks.some((l) => l.isFree) ? `<span class="badge badge-free">Freely Available Online</span>` : ''}
              ${item.year ? `<span class="badge">${esc(item.year)}</span>` : ''}
            </div>

            ${specs.length > 0 ? `
              <div class="detail-specs">
                ${specs.map((s) => `
                  <div>
                    <div class="spec-label">${esc(s.label)}</div>
                    <div class="spec-value">${esc(s.value)}</div>
                  </div>
                `).join('')}
              </div>
            ` : ''}

            ${item.summary ? `
              <div class="detail-section">
                <h4>Description / Summary</h4>
                <p class="detail-summary">${esc(item.summary)}</p>
              </div>
            ` : ''}

            <div class="detail-section">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.55rem;">
                <h4 style="margin:0;">Resource Links</h4>
                <button type="button" class="btn btn-ghost btn-sm" id="btn-detail-find-links" style="color:var(--accent);">
                  ${ICONS.sparkles} Find free links
                </button>
              </div>
              ${item.resourceLinks.length > 0 ? `
                <div class="resource-links-list">
                  ${item.resourceLinks.map((link) => `
                    <a class="resource-link-card ${link.isFree ? 'free-source' : ''}" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">
                      <div class="resource-link-text">
                        <div class="resource-link-title">${esc(link.label)}</div>
                        <div class="resource-link-url">${esc(link.url)}</div>
                      </div>
                      ${link.isFree ? `<span class="badge badge-free">Free</span>` : ''}
                      ${ICONS.external}
                    </a>
                  `).join('')}
                </div>
              ` : `
                <p style="margin:0;font-size:0.86rem;color:var(--text-tertiary);">No links attached yet. Try “Find free links” to check Archive.org and other open sources.</p>
              `}
            </div>
          </div>
        </div>
      </div>
      <div class="modal-footer modal-footer-split">
        <button type="button" class="btn btn-danger-ghost" id="btn-detail-delete">
          ${ICONS.trash} Delete
        </button>
        <div style="display:flex;gap:0.55rem;">
          <button type="button" class="btn btn-secondary" data-action="close">Close</button>
          <button type="button" class="btn btn-primary" id="btn-detail-edit">${ICONS.edit} Edit Item</button>
        </div>
      </div>
    </div>
  `);

  backdrop.querySelectorAll('[data-action="close"]').forEach((btn) => btn.addEventListener('click', closeModal));
  backdrop.querySelector('#btn-detail-edit').addEventListener('click', () => {
    openItemFormModal({ collectionId: item.collectionId, item });
  });
  backdrop.querySelector('#btn-detail-delete').addEventListener('click', () => {
    confirmDeleteItem(item.id);
  });

  backdrop.querySelector('#detail-quick-cover-input').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      const res = store.updateItem(item.id, { thumbnail: dataUrl });
      if (res.ok) {
        showToast('Cover thumbnail updated.', 'success');
        render();
        openItemDetailModal(item.id);
      } else {
        showToast(res.error, 'error');
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  backdrop.querySelector('#btn-detail-find-links').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Searching…`;
    try {
      const beforeCount = item.resourceLinks.length;
      const enriched = await enrichItemDetails(item, {
        preferredLang: item.language,
        collectionType: col?.type || 'books'
      });
      const added = enriched.resourceLinks.length - beforeCount;
      if (added > 0 || (!item.summary && enriched.summary) || (!item.thumbnail && enriched.thumbnail)) {
        const res = store.updateItem(item.id, {
          resourceLinks: enriched.resourceLinks,
          summary: item.summary || enriched.summary,
          thumbnail: item.thumbnail || enriched.thumbnail
        });
        if (res.ok) {
          showToast(added > 0 ? `Added ${added} online resource ${added === 1 ? 'link' : 'links'}!` : 'Updated item with newly found info.', 'success');
          render();
          openItemDetailModal(item.id);
          return;
        }
      }
      showToast('No additional free links found online.');
      btn.disabled = false;
      btn.innerHTML = `${ICONS.sparkles} Find free links`;
    } catch {
      showToast('Could not reach online sources right now.', 'error');
      btn.disabled = false;
      btn.innerHTML = `${ICONS.sparkles} Find free links`;
    }
  });
}

/* =========================================================
   ADD / EDIT ITEM MODAL
   ========================================================= */
function openItemFormModal({ collectionId, item = null, initialLookupTab = 'title' }) {
  const isEdit = Boolean(item);
  const col = store.getCollection(collectionId);
  const typeMeta = getTypeMeta(col?.type || 'books');

  let currentLinks = item?.resourceLinks ? item.resourceLinks.map((l) => ({ ...l })) : [];
  let currentThumb = item?.thumbnail || '';
  let lookupTab = initialLookupTab;

  const langOptionsHtml = LANGUAGES.map(
    (l) => `<option value="${esc(l.name)}">${esc(l.native !== l.name ? `${l.name} (${l.native})` : l.name)}</option>`
  ).join('');

  const backdrop = openModal(`
    <div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="item-modal-title">
      <div class="modal-header">
        <h3 class="modal-title" id="item-modal-title">${isEdit ? 'Edit Item' : `Add to ${esc(col?.name || 'Collection')}`}</h3>
        <button type="button" class="btn-icon btn-icon-sm" data-action="close" aria-label="Close">${ICONS.close}</button>
      </div>

      <div class="modal-body">
        ${!isEdit ? `
          <div class="lookup-panel">
            <div class="lookup-tabs" role="tablist" aria-label="Auto-fill lookup method">
              <button type="button" class="lookup-tab ${lookupTab === 'title' ? 'active' : ''}" data-lookup-tab="title" role="tab">
                ${ICONS.search} Search Title
              </button>
              <button type="button" class="lookup-tab ${lookupTab === 'isbn' ? 'active' : ''}" data-lookup-tab="isbn" role="tab">
                ${ICONS.book} Search ISBN
              </button>
              <button type="button" class="lookup-tab ${lookupTab === 'scan' ? 'active' : ''}" data-lookup-tab="scan" role="tab">
                ${ICONS.barcode} Scan Barcode
              </button>
            </div>

            <div id="lookup-tab-content"></div>
            <div id="lookup-status" class="lookup-status hidden"></div>
            <div id="search-results-box" class="search-results-box hidden"></div>
          </div>
        ` : ''}

        <form id="item-form" class="form-stack">
          <div class="thumb-editor">
            <div class="thumb-preview" id="form-thumb-preview">
              ${currentThumb
                ? `<img src="${esc(currentThumb)}" alt="Cover preview" />`
                : `<span>No cover</span>`
              }
            </div>
            <div class="thumb-controls">
              <label style="font-size:0.81rem;font-weight:600;color:var(--text-secondary);">Thumbnail picture</label>
              <div class="thumb-actions">
                <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                  ${ICONS.upload} Upload image
                  <input type="file" accept="image/*" id="form-thumb-file" class="hidden" />
                </label>
                <button type="button" class="btn btn-ghost btn-sm ${currentThumb ? '' : 'hidden'}" id="btn-thumb-remove" style="color:var(--danger);">Remove</button>
              </div>
              <input type="url" id="form-thumb-url" placeholder="Or paste image URL (https://…)" value="${/^https?:\/\//i.test(currentThumb) ? esc(currentThumb) : ''}" style="padding:0.46rem 0.7rem;border-radius:var(--radius-xs);border:1px solid var(--border-medium);background:var(--bg-input);font-size:0.82rem;" />
            </div>
          </div>

          <div class="form-grid">
            ${isEdit ? `
            <div class="field form-full">
              <label for="f-collection">Collection</label>
              <select id="f-collection" class="lookup-lang-select" style="width:100%;padding:0.46rem 0.7rem;border-radius:var(--radius-xs);border:1px solid var(--border-medium);background:var(--bg-input);font-size:0.82rem;">
                ${store.getCollections().map((c) => `<option value="${esc(c.id)}" ${c.id === collectionId ? 'selected' : ''}>${esc(c.name)}${c.id === collectionId ? ' (current)' : ''}</option>`).join('')}
              </select>
              <span class="field-hint" style="margin-top:0.3rem;">Move this item to another collection by changing this dropdown.</span>
            </div>
            ` : ''}
            <div class="field form-full">
              <label for="f-title">Title *</label>
              <input type="text" id="f-title" required placeholder="Enter title" value="${esc(item?.title || '')}" />
            </div>

            <div class="field">
              <label for="f-author">${esc(typeMeta.authorLabel)}</label>
              <input type="text" id="f-author" placeholder="${esc(typeMeta.authorLabel)}" value="${esc(item?.author || '')}" />
            </div>

            <div class="field">
              <label for="f-language">Language</label>
              <input type="text" id="f-language" list="language-datalist" placeholder="e.g., Kannada, English" value="${esc(item?.language || 'Kannada')}" />
              <datalist id="language-datalist">
                ${LANGUAGES.map((l) => `<option value="${esc(l.name)}">${esc(l.native)}</option>`).join('')}
              </datalist>
            </div>

            <div class="field">
              <label for="f-genre">Genre</label>
              <input type="text" id="f-genre" placeholder="e.g., Novel, History, RPG" value="${esc(item?.genre || '')}" />
            </div>

            <div class="field">
              <label for="f-publisher">Publisher</label>
              <input type="text" id="f-publisher" placeholder="Publisher name" value="${esc(item?.publisher || '')}" />
            </div>

            <div class="field">
              <label for="f-year">Year of publication</label>
              <input type="text" id="f-year" placeholder="e.g., 2021" value="${esc(item?.year || '')}" />
            </div>

            <div class="field">
              <label for="f-pages">${esc(typeMeta.pagesLabel)}</label>
              <input type="text" id="f-pages" placeholder="e.g., 320" value="${esc(item?.pages || '')}" />
            </div>

            <div class="field">
              <label for="f-mrp">MRP</label>
              <input type="text" id="f-mrp" placeholder="e.g., ₹350" value="${esc(item?.mrp || '')}" />
            </div>

            <div class="field">
              <label for="f-isbn">ISBN / Code</label>
              <input type="text" id="f-isbn" placeholder="Optional barcode or ISBN" value="${esc(item?.isbn || '')}" />
            </div>

            <div class="field form-full">
              <label for="f-summary">Description or Summary</label>
              <textarea id="f-summary" rows="3" placeholder="Brief summary, notes, or synopsis…">${esc(item?.summary || '')}</textarea>
            </div>
          </div>

          <div class="section-divider">
            <span class="section-label">Resource Links</span>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <button type="button" class="btn btn-warm btn-sm" id="btn-find-free-links">
                ${ICONS.sparkles} Find free links
              </button>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-add-link-row">
                ${ICONS.plus} Add link
              </button>
            </div>
          </div>

          <div class="links-editor" id="links-editor"></div>
          <span class="field-hint">Free links from Archive.org, Project Gutenberg, and Wikipedia are added automatically when found. You can edit or remove any field.</span>
        </form>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-action="close">Cancel</button>
        <button type="submit" form="item-form" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Add to Collection'}</button>
      </div>
    </div>
  `);

  backdrop.querySelectorAll('[data-action="close"]').forEach((btn) => btn.addEventListener('click', closeModal));

  /* Thumbnail controls */
  const thumbPreview = backdrop.querySelector('#form-thumb-preview');
  const thumbUrlInput = backdrop.querySelector('#form-thumb-url');
  const thumbRemoveBtn = backdrop.querySelector('#btn-thumb-remove');

  function setThumbnail(src) {
    currentThumb = src || '';
    if (currentThumb) {
      thumbPreview.innerHTML = `<img src="${esc(currentThumb)}" alt="Cover preview" />`;
      thumbRemoveBtn.classList.remove('hidden');
    } else {
      thumbPreview.innerHTML = `<span>No cover</span>`;
      thumbRemoveBtn.classList.add('hidden');
    }
    if (/^https?:\/\//i.test(currentThumb)) {
      thumbUrlInput.value = currentThumb;
    } else if (!currentThumb) {
      thumbUrlInput.value = '';
    }
  }

  backdrop.querySelector('#form-thumb-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setThumbnail(dataUrl);
      thumbUrlInput.value = '';
      showToast('Image uploaded and optimized.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  thumbUrlInput.addEventListener('input', (e) => {
    const val = e.target.value.trim();
    if (!val) {
      setThumbnail('');
    } else if (/^https?:\/\//i.test(val)) {
      setThumbnail(val);
    }
  });

  thumbRemoveBtn.addEventListener('click', () => setThumbnail(''));

  /* Resource Links Editor */
  const linksEditor = backdrop.querySelector('#links-editor');
  function renderLinkRows() {
    if (currentLinks.length === 0) {
      linksEditor.innerHTML = `<div style="font-size:0.83rem;color:var(--text-tertiary);padding:0.2rem 0;">No resource links yet.</div>`;
      return;
    }
    linksEditor.innerHTML = currentLinks.map((link, idx) => `
      <div class="link-edit-row" data-link-idx="${idx}">
        <input type="text" class="link-label-input" placeholder="Label (e.g., Archive.org)" value="${esc(link.label || '')}" />
        <input type="url" class="link-url-input" placeholder="https://…" value="${esc(link.url || '')}" />
        <button type="button" class="btn-icon btn-icon-sm" data-remove-link="${idx}" title="Remove link" aria-label="Remove link" style="color:var(--danger);">${ICONS.trash}</button>
      </div>
    `).join('');

    linksEditor.querySelectorAll('.link-label-input').forEach((inp, idx) => {
      inp.addEventListener('input', (e) => { currentLinks[idx].label = e.target.value; });
    });
    linksEditor.querySelectorAll('.link-url-input').forEach((inp, idx) => {
      inp.addEventListener('input', (e) => {
        currentLinks[idx].url = e.target.value;
        if (e.target.value.includes('archive.org') || e.target.value.includes('gutenberg.org')) {
          currentLinks[idx].isFree = true;
        }
      });
    });
    linksEditor.querySelectorAll('[data-remove-link]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.removeLink);
        currentLinks.splice(i, 1);
        renderLinkRows();
      });
    });
  }
  renderLinkRows();

  backdrop.querySelector('#btn-add-link-row').addEventListener('click', () => {
    currentLinks.push({ label: '', url: '', isFree: false });
    renderLinkRows();
  });

  function readFormValues() {
    return {
      collectionId: backdrop.querySelector('#f-collection')?.value || collectionId,
      title: backdrop.querySelector('#f-title').value.trim(),
      author: backdrop.querySelector('#f-author').value.trim(),
      language: backdrop.querySelector('#f-language').value.trim(),
      genre: backdrop.querySelector('#f-genre').value.trim(),
      publisher: backdrop.querySelector('#f-publisher').value.trim(),
      year: backdrop.querySelector('#f-year').value.trim(),
      pages: backdrop.querySelector('#f-pages').value.trim(),
      mrp: backdrop.querySelector('#f-mrp').value.trim(),
      isbn: backdrop.querySelector('#f-isbn').value.trim(),
      summary: backdrop.querySelector('#f-summary').value.trim(),
      thumbnail: currentThumb,
      resourceLinks: currentLinks
        .filter((l) => l.url && /^https?:\/\//i.test(l.url.trim()))
        .map((l) => ({
          label: (l.label || '').trim(),
          url: l.url.trim(),
          isFree: Boolean(l.isFree || l.url.includes('archive.org') || l.url.includes('gutenberg.org'))
        }))
    };
  }

  function populateForm(data) {
    const setIfPresent = (selector, val) => {
      const el = backdrop.querySelector(selector);
      if (el && val !== undefined && val !== null && String(val).trim() !== '') {
        el.value = String(val).trim();
      }
    };
    
    setIfPresent('#f-title', data.title);
    setIfPresent('#f-author', data.author);
    setIfPresent('#f-language', data.language);
    setIfPresent('#f-genre', data.genre);
    setIfPresent('#f-publisher', data.publisher);
    setIfPresent('#f-year', data.year);
    setIfPresent('#f-pages', data.pages);
    setIfPresent('#f-mrp', data.mrp);
    setIfPresent('#f-isbn', data.isbn);
    setIfPresent('#f-summary', data.summary);
    if (data.thumbnail) setThumbnail(data.thumbnail);
    
    if (Array.isArray(data.resourceLinks) && data.resourceLinks.length > 0) {
      const seen = new Set(currentLinks.map((l) => l.url));
      for (const l of data.resourceLinks) {
        if (l?.url && !seen.has(l.url)) {
          seen.add(l.url);
          currentLinks.push({ ...l });
        }
      }
      renderLinkRows();
    }
    /*backdrop.querySelector('#f-title').value = data.title || '';
    backdrop.querySelector('#f-author').value = data.author || '';
    backdrop.querySelector('#f-language').value = data.language || '';
    backdrop.querySelector('#f-genre').value = data.genre || '';
    backdrop.querySelector('#f-publisher').value = data.publisher || '';
    backdrop.querySelector('#f-year').value = data.year || '';
    backdrop.querySelector('#f-pages').value = data.pages || '';
    backdrop.querySelector('#f-mrp').value = data.mrp || '';
    backdrop.querySelector('#f-isbn').value = data.isbn || '';
    backdrop.querySelector('#f-summary').value = data.summary || '';
    setThumbnail(data.thumbnail || '');
    currentLinks = Array.isArray(data.resourceLinks) ? data.resourceLinks.map((l) => ({ ...l })) : [];
    renderLinkRows();*/
  }

  backdrop.querySelector('#btn-find-free-links').addEventListener('click', async (e) => {
    const vals = readFormValues();
    if (!vals.title && !vals.isbn) {
      showToast('Enter a title or ISBN first.', 'error');
      return;
    }
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Finding…`;
    try {
      const before = currentLinks.length;
      const enriched = await enrichItemDetails(vals, {
        preferredLang: langValueToCode(vals.language) || 'kn',
        collectionType: col?.type || 'books'
      });
      currentLinks = enriched.resourceLinks;
      renderLinkRows();
      if (!vals.summary && enriched.summary) backdrop.querySelector('#f-summary').value = enriched.summary;
      if (!currentThumb && enriched.thumbnail) setThumbnail(enriched.thumbnail);
      const diff = currentLinks.length - before;
      showToast(diff > 0 ? `Found ${diff} new resource ${diff === 1 ? 'link' : 'links'}!` : 'No new free links found.', diff > 0 ? 'success' : 'info');
    } catch {
      showToast('Could not search online sources right now.', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = `${ICONS.sparkles} Find free links`;
    }
  });

  /* ---------- Lookup Panel (Add Mode only) ---------- */
  if (!isEdit) {
    const tabContent = backdrop.querySelector('#lookup-tab-content');
    const statusEl = backdrop.querySelector('#lookup-status');
    const resultsBox = backdrop.querySelector('#search-results-box');
    let selectedLookupLang = 'Kannada';
     // Normalize whatever the <select> or input holds ('Kannada', 'ಕನ್ನಡ', 'kn', etc.) -> 'kn'
    function langValueToCode(val) {
      const v = String(val || '').trim().toLowerCase();
      if (!v) return '';
      if (v === 'kn' || v === 'kannada' || v === 'ಕನ್ನಡ') return 'kn';
      const found = LANGUAGES.find(
        (l) => l.code === v || l.name.toLowerCase() === v || l.native.toLowerCase() === v
      );
      return found ? found.code : v;
    }

    function setStatus(msg, type = 'info', loading = false) {
      if (!msg) {
        statusEl.classList.add('hidden');
        statusEl.innerHTML = '';
        return;
      }
      statusEl.classList.remove('hidden', 'error', 'success');
      if (type === 'error') statusEl.classList.add('error');
      if (type === 'success') statusEl.classList.add('success');
      statusEl.innerHTML = `${loading ? '<span class="spinner"></span>' : ''}<span>${esc(msg)}</span>`;
    }

    function renderFallbackLinks(rawQuery) {
      const links = buildWebFallbackLinks(rawQuery, isValidIsbn(rawQuery) ? rawQuery : '');
      if (!links.length) {
        resultsBox.classList.add('hidden');
        resultsBox.innerHTML = '';
        return;
      }
      resultsBox.classList.remove('hidden');
      resultsBox.innerHTML = `
        <div style="padding:0.75rem;border-top:1px solid var(--border-subtle, var(--border-medium));">
          <div style="font-size:0.82rem;color:var(--text-secondary);margin-bottom:0.55rem;">
            Quick external lookups for <strong>${esc(rawQuery)}</strong>:
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:0.45rem;">
            ${links.map((l) => `
              <a class="btn btn-secondary btn-sm" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
                ${esc(l.label)} ${ICONS.external}
              </a>
            `).join('')}
          </div>
        </div>
      `;
    }

    function renderResults(results, preferredLangName, rawQuery = '') {
      if (!results || results.length === 0) {
        const links = buildWebFallbackLinks(rawQuery, isValidIsbn(rawQuery) ? rawQuery : '');
        setStatus('No catalog matches found. Try direct lookups below or fill fields manually.', 'error');
        if (links.length) {
          resultsBox.classList.remove('hidden');
          resultsBox.innerHTML = `
            <div style="display:flex;flex-wrap:wrap;gap:0.45rem;padding:0.75rem;">
              ${links.map((l) => `
                <a class="btn btn-secondary btn-sm" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">
                  ${esc(l.label)} ${ICONS.external}
                </a>
              `).join('')}
            </div>
          `;
        }
        return;
      }
      resultsBox.classList.remove('hidden');
      resultsBox.innerHTML = results.map((r, idx) => {
        const hasFree = r.resourceLinks?.some((l) => l.isFree);
        return `
          <button type="button" class="search-result-item" data-pick-result="${idx}">
            ${r.thumbnail
              ? `<img class="search-result-thumb" src="${esc(r.thumbnail)}" alt="" loading="lazy" />`
              : `<div class="search-result-thumb">No img</div>`
            }
            <div class="search-result-info">
              <div class="search-result-title">${esc(r.title || 'Untitled')}</div>
              <div class="search-result-sub">
                ${esc([r.author, r.publisher, r.year].filter(Boolean).join(' · '))}
              </div>
              <div class="search-result-badges">
                <span class="badge">${esc(r.source)}</span>
                ${r.language ? `<span class="badge badge-accent">${esc(r.language)}</span>` : ''}
                ${hasFree ? `<span class="badge badge-free">Free online</span>` : ''}
              </div>
            </div>
          </button>
        `;
      }).join('');

      resultsBox.querySelectorAll('[data-pick-result]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const picked = results[Number(btn.dataset.pickResult)];
          if (!picked) return;
          populateForm(picked);
          resultsBox.classList.add('hidden');
          setStatus(`Loaded “${picked.title}”. Checking Archive.org and ${preferredLangName || 'Kannada'} sources…`, 'info', true);

          try {
            const enriched = await enrichItemDetails(picked, {
              preferredLang: preferredLangName || picked.language,
              collectionType: col?.type || 'books'
            });
            if (!enriched.language && preferredLangName) {
              enriched.language = preferredLangName;
            }
            populateForm(enriched);
            const freeCount = enriched.resourceLinks.filter((l) => l.isFree).length;
            setStatus(
              freeCount > 0
                ? `Fields populated (${freeCount} free online ${freeCount === 1 ? 'link' : 'links'} found). Review & edit anything below.`
                : 'Fields populated! Missing details were left blank for you to fill in.',
              'success'
            );
          } catch {
            setStatus('Fields populated! Review & edit anything below.', 'success');
          }
        });
      });
    }

    async function runIsbnLookup(isbnVal, langName) {
      resultsBox.classList.add('hidden');
      setStatus(`Searching ISBN ${isbnVal} across libraries and Archive.org…`, 'info', true);
      try {
        const langCode = langValueToCode(selectedLookupLang);
        const res = await searchByIsbn(isbnVal, {
          preferredLang: langCode,
          collectionType: col?.type || 'books'
        });
        if (res.length === 0) {
          renderResults([], langName, isbnVal);
        } else if (res.length === 1) {
          populateForm(res[0]);
          const enriched = await enrichItemDetails(res[0], {
            preferredLang: langName || res[0].language,
            collectionType: col?.type || 'books'
          });
          populateForm(enriched);
          const freeCount = enriched.resourceLinks.filter((l) => l.isFree).length;
          setStatus(
            freeCount > 0
              ? `Found match with ${freeCount} free online ${freeCount === 1 ? 'link' : 'links'}! Review & edit below.`
              : 'Found match! Review and fill any blank fields below.',
            'success'
          );
        } else {
          setStatus(`Found ${res.length} matches. Select one to auto-fill.`, 'success');
          renderResults(res, langName, isbnVal);
        }
      } catch (err) {
        setStatus(err.message || 'ISBN search failed.', 'error');
        renderFallbackLinks(isbnVal);
      }
    }

    function renderLookupTab() {
      activeScanner.stop();
      setStatus('');
      resultsBox.classList.add('hidden');

      backdrop.querySelectorAll('[data-lookup-tab]').forEach((t) => {
        t.classList.toggle('active', t.dataset.lookupTab === lookupTab);
      });

      const langSelectHtml = `
        <select class="lookup-lang-select" id="lookup-lang-select" aria-label="Preferred language for results" title="Preferred language">
          <option value="">Any language</option>
          ${langOptionsHtml}
        </select>
      `;

      if (lookupTab === 'title') {
        tabContent.innerHTML = `
          <div class="lookup-row">
            <input type="text" class="lookup-input" id="lookup-title-input" placeholder="e.g., Malegalalli Madumagalu or Ajnyaata…" />
            ${langSelectHtml}
            <button type="button" class="btn btn-primary" id="btn-do-title-search">${ICONS.search} Search</button>
          </div>
          <div class="field-hint" style="margin-top:0.45rem;">Defaults to Kannada. Results include Archive.org, Google Books, Open Library, and Kannada Wikipedia.</div>
        `;
        const langSel = tabContent.querySelector('#lookup-lang-select');
        langSel.value = selectedLookupLang;
        langSel.addEventListener('change', (e) => { selectedLookupLang = e.target.value; });

        const inp = tabContent.querySelector('#lookup-title-input');
        const goSearch = async () => {
          const q = inp.value.trim();
          if (!q) return setStatus('Enter a title to search.', 'error');
          resultsBox.classList.add('hidden');
          setStatus(`Searching${selectedLookupLang ? ` in ${selectedLookupLang}` : ''} and checking Archive.org…`, 'info', true);
          try {
            const langCode = langValueToCode(selectedLookupLang);
            const res = await searchByTitle(q, {
              preferredLang: langCode,
              collectionType: col?.type || 'books'
            });
            if (res.length > 0) {
              setStatus(`Showing ${res.length} ${res.length === 1 ? 'result' : 'results'}. Click one to populate the form.`, 'success');
              renderResults(res, selectedLookupLang, q);
            } else {
              renderResults([], selectedLookupLang, q);
            }
          } catch (err) {
            setStatus(err.message || 'Search failed.', 'error');
            renderFallbackLinks(q);
          }
        };
        tabContent.querySelector('#btn-do-title-search').addEventListener('click', goSearch);
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            goSearch();
          }
        });
        inp.focus();
      } else if (lookupTab === 'isbn') {
        tabContent.innerHTML = `
          <div class="lookup-row">
            <input type="text" class="lookup-input" id="lookup-isbn-input" inputmode="numeric" placeholder="Enter 10 or 13 digit ISBN (e.g., 9788192523859)" />
            ${langSelectHtml}
            <button type="button" class="btn btn-primary" id="btn-do-isbn-search">${ICONS.search} Lookup</button>
          </div>
          <div class="field-hint" style="margin-top:0.45rem;">Hyphens are removed automatically. Checks ISBN-13/10 variants across APIs and provides direct Google/Sampada/Total Kannada fallback links.</div>
        `;
        const langSel = tabContent.querySelector('#lookup-lang-select');
        langSel.value = selectedLookupLang;
        langSel.addEventListener('change', (e) => { selectedLookupLang = e.target.value; });

        const inp = tabContent.querySelector('#lookup-isbn-input');
        const goIsbn = () => runIsbnLookup(inp.value.trim(), selectedLookupLang);
        tabContent.querySelector('#btn-do-isbn-search').addEventListener('click', goIsbn);
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            goIsbn();
          }
        });
        inp.focus();
      } else {
        tabContent.innerHTML = `
          <div class="scanner-box">
            <div class="scanner-viewport" id="scanner-viewport">
              <div style="color:rgba(255,255,255,0.75);font-size:0.86rem;padding:1.5rem;text-align:center;">
                Click “Start Camera” to scan a barcode, or upload a photo of the ISBN barcode below.
              </div>
            </div>
            <div class="scanner-controls">
              <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-start-cam">${ICONS.camera} Start Camera</button>
                <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                  ${ICONS.upload} Upload Photo
                  <input type="file" accept="image/*" capture="environment" id="scan-file-input" class="hidden" />
                </label>
              </div>
              ${langSelectHtml}
            </div>
          </div>
        `;
        const langSel = tabContent.querySelector('#lookup-lang-select');
        langSel.value = selectedLookupLang;
        langSel.addEventListener('change', (e) => { selectedLookupLang = e.target.value; });

        const viewport = tabContent.querySelector('#scanner-viewport');
        const startBtn = tabContent.querySelector('#btn-start-cam');

        startBtn.addEventListener('click', async () => {
          if (activeScanner.active) {
            activeScanner.stop();
            startBtn.innerHTML = `${ICONS.camera} Start Camera`;
            viewport.innerHTML = `<div style="color:rgba(255,255,255,0.75);font-size:0.86rem;padding:1.5rem;text-align:center;">Camera paused.</div>`;
            setStatus('');
            return;
          }
          startBtn.textContent = 'Stop Camera';
          try {
            await activeScanner.start(
              viewport,
              (code) => {
                startBtn.innerHTML = `${ICONS.camera} Start Camera`;
                showToast(`Scanned ISBN: ${code}`, 'success');
                runIsbnLookup(code, selectedLookupLang);
              },
              (msg) => setStatus(msg, 'info', true)
            );
          } catch (err) {
            startBtn.innerHTML = `${ICONS.camera} Start Camera`;
            setStatus(err.message, 'error');
          }
        });

        tabContent.querySelector('#scan-file-input').addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setStatus('Reading barcode from photo…', 'info', true);
          try {
            const code = await activeScanner.scanImageFile(file);
            showToast(`Detected ISBN: ${code}`, 'success');
            runIsbnLookup(code, selectedLookupLang);
          } catch (err) {
            setStatus(err.message, 'error');
          }
        });
      }
    }

    backdrop.querySelectorAll('[data-lookup-tab]').forEach((tab) => {
      tab.addEventListener('click', () => {
        lookupTab = tab.dataset.lookupTab;
        renderLookupTab();
      });
    });

    renderLookupTab();
  }

  /* Form submit */
  backdrop.querySelector('#item-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const values = readFormValues();
    if (!values.title) {
      showToast('Please enter a title.', 'error');
      return;
    }

    if (isEdit) {
      const newCollectionId = values.collectionId || item.collectionId;
      const moved = newCollectionId !== item.collectionId;
      const res = store.updateItem(item.id, values);
      if (res.ok) {
        if (moved) {
          const targetCol = store.getCollection(newCollectionId);
          showToast(`Item moved to “${targetCol?.name || 'collection'}”.`, 'success');
        } else {
          showToast('Item updated.', 'success');
        }
        closeModal();
        render();
      } else {
        showToast(res.error, 'error');
      }
    } else {
      const res = store.addItem(collectionId, values);
      if (res.ok) {
        showToast(`Added “${values.title}” to ${col?.name || 'collection'}.`, 'success');
        closeModal();
        render();
      } else {
        showToast(res.error, 'error');
      }
    }
  });
}

/* =========================================================
   BACKUP & RESTORE MODAL
   ========================================================= */
function openBackupModal() {
  const stats = store.getStorageStats();
  let pendingBackup = null;

  const backdrop = openModal(`
    <div class="modal modal-sm" style="max-width:510px;" role="dialog" aria-modal="true" aria-labelledby="backup-title">
      <div class="modal-header">
        <h3 class="modal-title" id="backup-title">Backup &amp; Restore</h3>
        <button type="button" class="btn-icon btn-icon-sm" data-action="close" aria-label="Close">${ICONS.close}</button>
      </div>
      <div class="modal-body">
        <div class="storage-meter">
          <div class="storage-meter-top">
            <span><strong>Device local storage</strong></span>
            <span style="color:var(--text-secondary);">${formatBytes(stats.usedBytes)} / ~5 MB</span>
          </div>
          <div class="meter-track">
            <div class="meter-fill" style="width:${Math.max(stats.percent, stats.usedBytes > 0 ? 2 : 0)}%;"></div>
          </div>
          <div class="field-hint" style="margin-top:0.5rem;">
            ${stats.collectionCount} ${stats.collectionCount === 1 ? 'collection' : 'collections'} &middot; ${stats.itemCount} ${stats.itemCount === 1 ? 'item' : 'items'} saved locally in this browser.
          </div>
        </div>

        <div class="backup-card">
          <h4>Export backup</h4>
          <p>Download all collections, items, cover thumbnails, and resource links as a portable JSON file.</p>
          <button type="button" class="btn btn-primary btn-sm" id="btn-export-json">
            ${ICONS.download} Download Backup (.json)
          </button>
        </div>

        <div class="backup-card" style="margin-bottom:0;">
          <h4>Restore from backup</h4>
          <p>Select a previously exported JSON backup file. You can choose to merge with or replace your current library.</p>
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
            ${ICONS.upload} Choose Backup File
            <input type="file" accept=".json,application/json" id="restore-file-input" class="hidden" />
          </label>
          <div id="restore-preview-area"></div>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" data-action="close">Done</button>
      </div>
    </div>
  `);

  backdrop.querySelectorAll('[data-action="close"]').forEach((btn) => btn.addEventListener('click', closeModal));

  backdrop.querySelector('#btn-export-json').addEventListener('click', () => {
    const payload = store.exportBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `my-library-backup-${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('Backup file downloaded.', 'success');
  });

  const previewArea = backdrop.querySelector('#restore-preview-area');
  backdrop.querySelector('#restore-file-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const validation = store.validateBackup(parsed);
        if (!validation.valid) {
          previewArea.innerHTML = `<div style="margin-top:0.75rem;color:var(--danger);font-size:0.84rem;">${esc(validation.error)}</div>`;
          pendingBackup = null;
          return;
        }
        pendingBackup = validation;
        const when = validation.exportedAt ? new Date(validation.exportedAt).toLocaleString() : 'Unknown date';
        previewArea.innerHTML = `
          <div class="restore-preview">
            <div><strong>Backup ready:</strong> ${validation.collections.length} ${validation.collections.length === 1 ? 'collection' : 'collections'}, ${validation.items.length} ${validation.items.length === 1 ? 'item' : 'items'}</div>
            <div style="color:var(--text-secondary);font-size:0.78rem;margin-top:0.15rem;">Exported: ${esc(when)}</div>
            <div class="restore-preview-actions">
              <button type="button" class="btn btn-primary btn-sm" id="btn-restore-merge">Merge into library</button>
              <button type="button" class="btn btn-danger btn-sm" id="btn-restore-replace">Replace library</button>
            </div>
          </div>
        `;

        previewArea.querySelector('#btn-restore-merge').addEventListener('click', () => {
          const res = store.restoreBackup(pendingBackup, 'merge');
          if (res.ok) {
            showToast(`Merged backup! Library now has ${res.collectionCount} collections & ${res.itemCount} items.`, 'success');
            closeModal();
            goHome();
          } else {
            showToast(res.error, 'error');
          }
        });

        previewArea.querySelector('#btn-restore-replace').addEventListener('click', () => {
          const res = store.restoreBackup(pendingBackup, 'replace');
          if (res.ok) {
            if (pendingBackup.theme) {
              applyTheme(pendingBackup.theme);
              syncThemeIcon();
            }
            showToast(`Restored ${res.collectionCount} collections & ${res.itemCount} items.`, 'success');
            closeModal();
            goHome();
          } else {
            showToast(res.error, 'error');
          }
        });
      } catch {
        previewArea.innerHTML = `<div style="margin-top:0.75rem;color:var(--danger);font-size:0.84rem;">Could not parse JSON. Make sure you picked a valid backup file.</div>`;
        pendingBackup = null;
      }
    };
    reader.readAsText(file);
  });
}

/* ---------- Initialize UI ---------- */
export function initUI({ searchEngine = null } = {}) {
  if (searchEngine && typeof setSearchEngine === 'function') {
    setSearchEngine(searchEngine);
  }
  appMain = document.getElementById('app-main');
  modalRoot = document.getElementById('modal-root');
  toastContainer = document.getElementById('toast-container');

  applyTheme(getTheme());
  syncThemeIcon();

  document.getElementById('btn-home')?.addEventListener('click', goHome);
  document.getElementById('btn-backup-open')?.addEventListener('click', openBackupModal);
  document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    syncThemeIcon();
  });

  render();
}
