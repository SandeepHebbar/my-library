/* =========================================================
   store.js — LocalStorage Persistence, CRUD, Backup & Restore
   ========================================================= */

export const STORAGE_KEY = 'my_library_data_v1';
export const THEME_KEY = 'my_library_theme_v1';
export const SCHEMA_VERSION = 1;

export const COLLECTION_TYPES = [
  { id: 'books', label: 'Books', authorLabel: 'Author', pagesLabel: 'Pages', defaultColor: '#2A4A3E' },
  { id: 'media', label: 'CD / DVD', authorLabel: 'Director / Artist', pagesLabel: 'Discs / Runtime', defaultColor: '#B85D3E' },
  { id: 'games', label: 'Games', authorLabel: 'Developer / Studio', pagesLabel: 'Players / Hours', defaultColor: '#2B5964' },
  { id: 'comics', label: 'Comics / Manga', authorLabel: 'Writer / Artist', pagesLabel: 'Pages / Issues', defaultColor: '#A66C29' },
  { id: 'magazines', label: 'Magazines', authorLabel: 'Editor / Contributor', pagesLabel: 'Pages / Issue', defaultColor: '#7A3643' },
  { id: 'other', label: 'Other', authorLabel: 'Creator / Author', pagesLabel: 'Pages / Count', defaultColor: '#435061' }
];

export const SHELF_COLORS = [
  { name: 'Forest', value: '#2A4A3E' },
  { name: 'Terracotta', value: '#B85D3E' },
  { name: 'Teal', value: '#2B5964' },
  { name: 'Amber', value: '#A66C29' },
  { name: 'Burgundy', value: '#7A3643' },
  { name: 'Olive', value: '#52613D' },
  { name: 'Slate', value: '#435061' },
  { name: 'Indigo', value: '#394A73' }
];

export function getTypeMeta(typeId) {
  return COLLECTION_TYPES.find((t) => t.id === typeId) || COLLECTION_TYPES[COLLECTION_TYPES.length - 1];
}

function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

function createEmptyState() {
  return {
    version: SCHEMA_VERSION,
    collections: [],
    items: []
  };
}

function normalizeResourceLinks(links) {
  if (!Array.isArray(links)) return [];
  const seen = new Set();
  const out = [];
  for (const link of links) {
    if (!link) continue;
    const url = String(link.url || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const key = url.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      label: String(link.label || '').trim() || new URL(url).hostname.replace(/^www\./, ''),
      url,
      isFree: Boolean(link.isFree)
    });
  }
  return out;
}

function normalizeItem(raw, fallbackCollectionId = '') {
  return {
    id: raw.id || uid('item'),
    collectionId: raw.collectionId || fallbackCollectionId,
    title: String(raw.title || '').trim(),
    author: String(raw.author || '').trim(),
    language: String(raw.language || '').trim(),
    genre: String(raw.genre || '').trim(),
    summary: String(raw.summary || '').trim(),
    resourceLinks: normalizeResourceLinks(raw.resourceLinks),
    pages: String(raw.pages ?? '').trim(),
    year: String(raw.year ?? '').trim(),
    publisher: String(raw.publisher || '').trim(),
    mrp: String(raw.mrp ?? '').trim(),
    thumbnail: String(raw.thumbnail || '').trim(),
    isbn: String(raw.isbn || '').trim(),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

function normalizeCollection(raw) {
  const typeMeta = getTypeMeta(raw.type || 'books');
  return {
    id: raw.id || uid('col'),
    name: String(raw.name || 'Untitled Collection').trim(),
    type: typeMeta.id,
    description: String(raw.description || '').trim(),
    color: String(raw.color || typeMeta.defaultColor),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString()
  };
}

class LibraryStore {
  constructor() {
    this.state = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createEmptyState();
      const collections = Array.isArray(parsed.collections)
        ? parsed.collections.map(normalizeCollection)
        : [];
      const validColIds = new Set(collections.map((c) => c.id));
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .map((item) => normalizeItem(item))
            .filter((item) => validColIds.has(item.collectionId))
        : [];
      return {
        version: SCHEMA_VERSION,
        collections,
        items
      };
    } catch (err) {
      console.error('Failed to load library data:', err);
      return createEmptyState();
    }
  }

  _save() {
    try {
      const serialized = JSON.stringify(this.state);
      localStorage.setItem(STORAGE_KEY, serialized);
      this._notify();
      return { ok: true };
    } catch (err) {
      console.error('Failed to save to localStorage:', err);
      return {
        ok: false,
        error: err && err.name === 'QuotaExceededError'
          ? 'Device local storage is full. Try removing or replacing large cover images, or export a backup.'
          : 'Could not save changes to local storage.'
      };
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify() {
    for (const fn of this.listeners) {
      try {
        fn(this.state);
      } catch (e) {
        console.error(e);
      }
    }
  }

  getCollections() {
    return [...this.state.collections];
  }

  getCollection(id) {
    return this.state.collections.find((c) => c.id === id) || null;
  }

  getItems(collectionId = null) {
    if (!collectionId) return [...this.state.items];
    return this.state.items.filter((i) => i.collectionId === collectionId);
  }

  getItem(id) {
    return this.state.items.find((i) => i.id === id) || null;
  }

  createCollection(data) {
    const prev = this.state.collections;
    const col = normalizeCollection({
      ...data,
      id: uid('col'),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    this.state.collections = [col, ...prev];
    const res = this._save();
    if (!res.ok) {
      this.state.collections = prev;
      return res;
    }
    return { ok: true, collection: col };
  }

  updateCollection(id, patch) {
    const idx = this.state.collections.findIndex((c) => c.id === id);
    if (idx === -1) return { ok: false, error: 'Collection not found.' };
    const prev = this.state.collections[idx];
    const updated = normalizeCollection({
      ...prev,
      ...patch,
      id: prev.id,
      createdAt: prev.createdAt,
      updatedAt: new Date().toISOString()
    });
    this.state.collections[idx] = updated;
    const res = this._save();
    if (!res.ok) {
      this.state.collections[idx] = prev;
      return res;
    }
    return { ok: true, collection: updated };
  }

  deleteCollection(id) {
    const prevCollections = this.state.collections;
    const prevItems = this.state.items;
    this.state.collections = prevCollections.filter((c) => c.id !== id);
    this.state.items = prevItems.filter((i) => i.collectionId !== id);
    const res = this._save();
    if (!res.ok) {
      this.state.collections = prevCollections;
      this.state.items = prevItems;
      return res;
    }
    return { ok: true };
  }

  addItem(collectionId, data) {
    if (!this.getCollection(collectionId)) {
      return { ok: false, error: 'Target collection not found.' };
    }
    const prev = this.state.items;
    const item = normalizeItem({
      ...data,
      id: uid('item'),
      collectionId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, collectionId);
    this.state.items = [item, ...prev];
    const res = this._save();
    if (!res.ok) {
      this.state.items = prev;
      return res;
    }
    return { ok: true, item };
  }

  updateItem(id, patch) {
    const idx = this.state.items.findIndex((i) => i.id === id);
    if (idx === -1) return { ok: false, error: 'Item not found.' };
    const nextCollectionId = patch.collectionId || this.state.items[idx].collectionId;
    if (!this.getCollection(nextCollectionId)) {
      return { ok: false, error: 'Target collection not found.' };
    }
    const prev = this.state.items[idx];
    const updated = normalizeItem({
      ...prev,
      ...patch,
      id: prev.id,
      collectionId: nextCollectionId,
      createdAt: prev.createdAt,
      updatedAt: new Date().toISOString()
    }, prev.collectionId);
    this.state.items[idx] = updated;
    const res = this._save();
    if (!res.ok) {
      this.state.items[idx] = prev;
      return res;
    }
    return { ok: true, item: updated };
  }

  moveItem(id, targetCollectionId) {
    return this.updateItem(id, { collectionId: targetCollectionId });
  }

  deleteItem(id) {
    const prev = this.state.items;
    this.state.items = prev.filter((i) => i.id !== id);
    const res = this._save();
    if (!res.ok) {
      this.state.items = prev;
      return res;
    }
    return { ok: true };
  }

  getStorageStats() {
    let usedBytes = 0;
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      usedBytes = new Blob([raw]).size;
    } catch {
      usedBytes = 0;
    }
    const approxQuotaBytes = 5 * 1024 * 1024;
    return {
      usedBytes,
      approxQuotaBytes,
      percent: Math.min(100, (usedBytes / approxQuotaBytes) * 100),
      collectionCount: this.state.collections.length,
      itemCount: this.state.items.length
    };
  }

  exportBackupPayload() {
    return {
      app: 'My Library',
      version: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      theme: localStorage.getItem(THEME_KEY) || 'light',
      collections: this.state.collections,
      items: this.state.items
    };
  }

  validateBackup(parsed) {
    if (!parsed || typeof parsed !== 'object') {
      return { valid: false, error: 'The selected file is not a valid JSON backup.' };
    }
    if (!Array.isArray(parsed.collections) || !Array.isArray(parsed.items)) {
      return { valid: false, error: 'Backup file is missing collections or items data.' };
    }
    const collections = parsed.collections.map(normalizeCollection);
    const colIds = new Set(collections.map((c) => c.id));
    const items = parsed.items
      .map((item) => normalizeItem(item))
      .filter((item) => colIds.has(item.collectionId));
    return {
      valid: true,
      exportedAt: parsed.exportedAt || null,
      theme: parsed.theme === 'dark' ? 'dark' : parsed.theme === 'light' ? 'light' : null,
      collections,
      items
    };
  }

  restoreBackup(validated, mode = 'replace') {
    const prevState = {
      version: this.state.version,
      collections: [...this.state.collections],
      items: [...this.state.items]
    };

    if (mode === 'replace') {
      this.state = {
        version: SCHEMA_VERSION,
        collections: validated.collections.map(normalizeCollection),
        items: validated.items.map((i) => normalizeItem(i))
      };
    } else {
      const colMap = new Map(this.state.collections.map((c) => [c.id, c]));
      for (const col of validated.collections) {
        if (!colMap.has(col.id)) {
          colMap.set(col.id, normalizeCollection(col));
        }
      }
      const itemMap = new Map(this.state.items.map((i) => [i.id, i]));
      for (const item of validated.items) {
        if (!itemMap.has(item.id) && colMap.has(item.collectionId)) {
          itemMap.set(item.id, normalizeItem(item));
        }
      }
      this.state = {
        version: SCHEMA_VERSION,
        collections: Array.from(colMap.values()),
        items: Array.from(itemMap.values())
      };
    }

    const res = this._save();
    if (!res.ok) {
      this.state = prevState;
      return res;
    }
    return {
      ok: true,
      collectionCount: this.state.collections.length,
      itemCount: this.state.items.length
    };
  }
}

export const store = new LibraryStore();

export function compressImageFile(file, maxWidth = 380, quality = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return 'light';
}

export function applyTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  localStorage.setItem(THEME_KEY, resolved);
  return resolved;
}
