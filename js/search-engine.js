export function normalizeIsbn(raw = '') {
  return String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
}

export function isValidIsbn10(isbn) {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += (10 - i) * Number(isbn[i]);
  const check = sum % 11 === 10 ? 'X' : String(sum % 11);
  return isbn[9] === check;
}

export function isValidIsbn13(isbn) {
  if (!/^(978|979)\d{10}$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10) === isbn[12];
}

export function isbnVariants(raw) {
  const clean = normalizeIsbn(raw);
  const out = new Set();
  if (isValidIsbn13(clean)) {
    out.add(clean);
    if (clean.startsWith('978')) {
      const core = clean.slice(3, 12);
      let sum = 0;
      for (let i = 0; i < 9; i++) sum += (10 - i) * Number(core[i]);
      const check = sum % 11 === 10 ? 'X' : String(sum % 11);
      out.add(core + check);
    }
  } else if (isValidIsbn10(clean)) {
    out.add(clean);
    const core = '978' + clean.slice(0, 9);
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 === 0 ? 1 : 3);
    out.add(core + String((10 - (sum % 10)) % 10));
  }
  return [...out];
}

function isBadThumbnail(url = '') {
  return !url || /og-default|placeholder|no-image|blank\.(png|jpg|webp)/i.test(url);
}

export class BookSearchEngine {
  constructor({ proxyEndpoint = '/api/book-lookup', timeoutMs = 7500 } = {}) {
    this.proxyEndpoint = proxyEndpoint;
    this.timeoutMs = timeoutMs;
  }

  async _json(url) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  async search({ query = '', isbn = '', lang = 'kn', collectionType = 'books' }) {
    const cleanIsbn = normalizeIsbn(isbn);
    const variants = cleanIsbn ? isbnVariants(cleanIsbn) : [];
    if (cleanIsbn && variants.length === 0) {
      throw new Error('Invalid ISBN checksum (expected valid ISBN-10 or ISBN-13).');
    }

    const jobs = [];

    // 1. Catalog JSON APIs (reliable, no scraping / no CAPTCHA)
    if (variants.length) {
      for (const v of variants) {
        jobs.push(this._fromGoogleBooks(`isbn:${v}`, lang));
        jobs.push(this._fromOpenLibraryIsbn(v));
      }
    } else if (query.trim()) {
      const q = query.trim();
      jobs.push(this._fromGoogleBooks(q, lang));
      jobs.push(this._fromOpenLibrarySearch(q, lang));
      jobs.push(this._fromArchive(q, lang));
    }

    const jsonSettled = await Promise.allSettled(jobs);
    let raw = jsonSettled.flatMap((s) => (s.status === 'fulfilled' ? s.value : []));

    // 2. Bookstore proxy (Total Kannada / SapnaOnline) only as a fallback when
    //    the JSON APIs yield nothing usable. These sites scrape client-rendered
    //    pages and are unreliable from a serverless fetch.
    const hasUsable = raw.some(
      (r) =>
        r?.title &&
        (r.author || r.publisher || r.year || r.summary || r.isbn || !isBadThumbnail(r.thumbnail))
    );
    if (!hasUsable && (variants.length || query.trim())) {
      const proxy = variants.length
        ? await this._fromProxy({ isbn: cleanIsbn, q: variants[0], lang, collectionType })
        : await this._fromProxy({ q: query.trim(), lang, collectionType });
      raw = raw.concat(proxy);
    }

    return this._rankAndMerge(raw, { query, isbn: cleanIsbn, lang });
  }

  async _fromGoogleBooks(q, lang) {
    const langParam = lang && !q.startsWith('isbn:') ? `&langRestrict=${encodeURIComponent(lang)}` : '';
    const data = await this._json(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}${langParam}&maxResults=8`
    );
    return (data?.items || []).map((vol) => {
      const info = vol.volumeInfo || {};
      const ids = info.industryIdentifiers || [];
      const isbn = ids.find((x) => x.type === 'ISBN_13')?.identifier
        || ids.find((x) => x.type === 'ISBN_10')?.identifier || '';
      const sale = vol.saleInfo?.listPrice;
      return {
        source: 'Google Books',
        scoreBias: 20,
        title: info.title || '',
        author: (info.authors || []).join(', '),
        language: info.language === 'kn' ? 'Kannada' : (info.language || ''),
        languageCode: info.language || '',
        genre: (info.categories || []).slice(0, 2).join(', '),
        publisher: info.publisher || '',
        year: String(info.publishedDate || '').slice(0, 4),
        pages: info.pageCount ? String(info.pageCount) : '',
        mrp: sale?.amount != null ? `${sale.currencyCode === 'INR' ? '₹' : ''}${sale.amount}` : '',
        isbn: normalizeIsbn(isbn),
        summary: info.description || '',
        thumbnail: (info.imageLinks?.thumbnail || '').replace(/^http:/i, 'https:'),
        resourceLinks: info.previewLink ? [{ label: 'Google Books', url: info.previewLink, isFree: false }] : []
      };
    });
  }

  async _fromOpenLibraryIsbn(isbn) {
    const data = await this._json(
      `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&jscmd=data&format=json`
    );
    const entry = data?.[`ISBN:${isbn}`];
    if (!entry) return [];
    return [{
      source: 'Open Library',
      scoreBias: 18,
      title: entry.title || '',
      author: (entry.authors || []).map((a) => a.name).join(', '),
      language: '',
      languageCode: '',
      genre: (entry.subjects || []).slice(0, 3).map((s) => s.name).join(', '),
      publisher: (entry.publishers || []).map((p) => p.name).join(', '),
      year: String(entry.publish_date || '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/)?.[0] || '',
      pages: entry.number_of_pages ? String(entry.number_of_pages) : '',
      mrp: '',
      isbn: normalizeIsbn(isbn),
      summary: entry.notes || '',
      thumbnail: entry.cover?.large || entry.cover?.medium || '',
      resourceLinks: entry.url ? [{ label: 'Open Library', url: entry.url, isFree: false }] : []
    }];
  }

  async _fromOpenLibrarySearch(q, lang) {
    const langParam = lang === 'kn' ? '&language=kan' : '';
    const data = await this._json(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}${langParam}&limit=6`
    );
    return (data?.docs || []).map((d) => ({
      source: 'Open Library',
      scoreBias: 12,
      title: d.title || '',
      author: (d.author_name || []).slice(0, 2).join(', '),
      language: lang === 'kn' ? 'Kannada' : '',
      languageCode: lang || '',
      genre: (d.subject || []).slice(0, 2).join(', '),
      publisher: (d.publisher || [])[0] || '',
      year: d.first_publish_year ? String(d.first_publish_year) : '',
      pages: d.number_of_pages_median ? String(d.number_of_pages_median) : '',
      mrp: '',
      isbn: normalizeIsbn((d.isbn || [])[0] || ''),
      summary: '',
      thumbnail: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '',
      resourceLinks: d.key ? [{ label: 'Open Library', url: `https://openlibrary.org${d.key}`, isFree: false }] : []
    }));
  }

  async _fromArchive(q, lang) {
    const langFilter = lang === 'kn' ? '+AND+language:(kan+OR+Kannada)' : '';
    const data = await this._json(
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}${langFilter}&fl[]=identifier,title,creator,year,language&rows=5&output=json`
    );
    return (data?.response?.docs || []).map((d) => ({
      source: 'Archive.org',
      scoreBias: 10,
      title: Array.isArray(d.title) ? d.title[0] : (d.title || ''),
      author: Array.isArray(d.creator) ? d.creator.join(', ') : (d.creator || ''),
      language: 'Kannada',
      languageCode: 'kn',
      genre: '',
      publisher: '',
      year: String(d.year || '').slice(0, 4),
      pages: '',
      mrp: '',
      isbn: '',
      summary: '',
      thumbnail: d.identifier ? `https://archive.org/services/img/${encodeURIComponent(d.identifier)}` : '',
      resourceLinks: d.identifier
        ? [{ label: 'Read / Borrow on Archive.org', url: `https://archive.org/details/${d.identifier}`, isFree: true }]
        : []
    }));
  }

  async _fromProxy({ q, isbn, lang, collectionType }) {
    if (!this.proxyEndpoint) return [];
    const params = new URLSearchParams({ q: q || '', isbn: isbn || '', lang, type: collectionType });
    const data = await this._json(`${this.proxyEndpoint}?${params.toString()}`);
    return (data?.results || [])
      .filter((r) => r?.title && !/\/books\/(index|authors|publishers)(\/|$)/i.test(r.resourceLinks?.[0]?.url || ''))
      .map((r) => ({
        ...r,
        scoreBias: lang === 'kn' ? 25 : 5,
        isbn: normalizeIsbn(r.isbn || isbn),
        thumbnail: isBadThumbnail(r.thumbnail) ? '' : r.thumbnail
      }));
  }

  _rankAndMerge(items, { isbn, lang }) {
    const groups = new Map();
    for (const item of items) {
      const key = item.isbn || item.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 40);
      if (!key) continue;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }

    const merged = [];
    for (const group of groups.values()) {
      const sorted = group.sort((a, b) => this._score(b, isbn, lang) - this._score(a, isbn, lang));
      const primary = { ...sorted[0] };
      const linkMap = new Map();

      for (const rec of sorted) {
        if (!primary.author && rec.author) primary.author = rec.author;
        if (!primary.publisher && rec.publisher) primary.publisher = rec.publisher;
        if (!primary.year && rec.year) primary.year = rec.year;
        if (!primary.pages && rec.pages) primary.pages = rec.pages;
        if (!primary.mrp && rec.mrp) primary.mrp = rec.mrp;
        if (!primary.genre && rec.genre) primary.genre = rec.genre;
        if (!primary.isbn && rec.isbn) primary.isbn = rec.isbn;
        if ((!primary.summary || primary.summary.length < 60) && rec.summary) primary.summary = rec.summary;
        if (isBadThumbnail(primary.thumbnail) && !isBadThumbnail(rec.thumbnail)) primary.thumbnail = rec.thumbnail;
        for (const l of rec.resourceLinks || []) {
          if (l?.url && !linkMap.has(l.url)) linkMap.set(l.url, l);
        }
      }

      primary.thumbnail = isBadThumbnail(primary.thumbnail) ? '' : primary.thumbnail;
      primary.resourceLinks = [...linkMap.values()];
      merged.push(primary);
    }

    return merged.sort((a, b) => this._score(b, isbn, lang) - this._score(a, isbn, lang)).slice(0, 12);
  }

  _score(rec, isbn, lang) {
    let s = rec.scoreBias || 0;
    if (isbn && rec.isbn && isbnVariants(isbn).includes(normalizeIsbn(rec.isbn))) s += 50;
    if (lang === 'kn' && (rec.languageCode === 'kn' || /[\u0C80-\u0CFF]/.test(rec.title))) s += 20;
    if (rec.author) s += 10;
    if (!isBadThumbnail(rec.thumbnail)) s += 8;
    if (rec.publisher) s += 5;
    return s;
  }
}
