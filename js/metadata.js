/* =========================================================
   metadata.js — Language-Aware Search & Free Resource Lookup
   Sources: Optional Web Search Proxy (Google/Sampada/Total Kannada),
            Google Books, Open Library, Internet Archive,
            Wikipedia (in selected language), Gutendex
   Rule: Missing fields are always left blank ("").
   ========================================================= */
import { parserRouter } from './parsers.js';
import { BookSearchEngine, normalizeIsbn, isbnVariants } from './search-engine.js';
export { normalizeIsbn, isbnVariants };

let engine = new BookSearchEngine({ proxyEndpoint: '/api/book-lookup' });

export function setSearchEngine(instance) {
  if (instance) engine = instance;
}

export function parseBookHtml(html, url = '') {
  return parserRouter.parseHtml(html, url);
}

export async function fetchBookPageMetadata(url, { timeoutMs = 8500 } = {}) {
  const res = await parserRouter.getParse(url, { timeoutMs });
  return res.ok && res.data ? res.data : null;
}

export const LANGUAGES = [
  { code: 'kn', iso3: 'kan', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'en', iso3: 'eng', name: 'English', native: 'English' },
  { code: 'hi', iso3: 'hin', name: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', iso3: 'tam', name: 'Tamil', native: 'தமிழ்' },
  { code: 'te', iso3: 'tel', name: 'Telugu', native: 'తెలుగు' },
  { code: 'ml', iso3: 'mal', name: 'Malayalam', native: 'മലയാളം' },
  { code: 'mr', iso3: 'mar', name: 'Marathi', native: 'मराठी' },
  { code: 'sa', iso3: 'san', name: 'Sanskrit', native: 'संस्कृतम्' },
  { code: 'bn', iso3: 'ben', name: 'Bengali', native: 'বাংলা' },
  { code: 'gu', iso3: 'guj', name: 'Gujarati', native: 'ગુજરાતી' },
  { code: 'pa', iso3: 'pan', name: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { code: 'ur', iso3: 'urd', name: 'Urdu', native: 'اردو' },
  { code: 'fr', iso3: 'fre', name: 'French', native: 'Français' },
  { code: 'de', iso3: 'ger', name: 'German', native: 'Deutsch' },
  { code: 'es', iso3: 'spa', name: 'Spanish', native: 'Español' },
  { code: 'ja', iso3: 'jpn', name: 'Japanese', native: '日本語' }
];

const METADATA_CONFIG = {
  // Optional backend endpoint (e.g. '/api/book-lookup') to fetch live Google/Kannada bookstore results
  webSearchEndpoint: ''
};

/*
export function configureMetadataLookup({ webSearchEndpoint = '' } = {}) {
  METADATA_CONFIG.webSearchEndpoint = String(webSearchEndpoint || '').trim();
}
*/

export function configureMetadataLookup({ webSearchEndpoint = '/api/book-lookup', timeoutMs = 7500 } = {}) {
  engine = new BookSearchEngine({ proxyEndpoint: webSearchEndpoint, timeoutMs });
}

export function findLanguage(value) {
  if (!value) return null;
  const v = String(value).trim().toLowerCase();
  return LANGUAGES.find(
    (l) => l.code === v || l.iso3 === v || l.name.toLowerCase() === v || l.native.toLowerCase() === v
  ) || null;
}

export function getLanguageLabel(value) {
  const found = findLanguage(value);
  return found ? found.name : String(value || '').trim();
}

export function getLanguageDisplay(value) {
  const found = findLanguage(value);
  if (!found) return String(value || '').trim();
  return found.native !== found.name ? `${found.name} (${found.native})` : found.name;
}

/*export function normalizeIsbn(raw) {
  return String(raw || '').replace(/[^0-9Xx]/g, '').toUpperCase();
}*/

export function isValidIsbn(raw) {
  const clean = normalizeIsbn(raw);
  return clean.length === 10 || clean.length === 13;
}

export function isbn13To10(raw) {
  const clean = normalizeIsbn(raw);
  if (!/^978\d{10}$/.test(clean)) return '';
  const core9 = clean.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += (10 - i) * Number(core9[i]);
  }
  const rem = (11 - (sum % 11)) % 11;
  return core9 + (rem === 10 ? 'X' : String(rem));
}

export function isbn10To13(raw) {
  const clean = normalizeIsbn(raw);
  if (!/^\d{9}[\dX]$/.test(clean)) return '';
  const core12 = '978' + clean.slice(0, 9);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(core12[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return core12 + String(check);
}

export function buildWebFallbackLinks(query = '', isbn = '') {
  const term = normalizeIsbn(isbn) || String(query || '').trim();
  if (!term) return [];
  const q = encodeURIComponent(term);
  return [
    { label: 'Google Search', url: `https://www.google.com/search?q=${q}`, isFree: false },
    { label: 'Total Kannada Search', url: `https://www.totalkannada.com/search-products?q=${q}`, isFree: false },
    { label: 'SapnaOnline Search', url: `https://www.sapnaonline.com/search?keyword=${q}`, isFree: false },
    { label: 'Sampada Search', url: `https://sampada.net/search?q=${q}`, isFree: false },
    { label: 'Archive.org Search', url: `https://archive.org/search?query=${encodeURIComponent(`"${term}"`)}`, isFree: true }
  ];
}

function httpsUrl(url) {
  if (!url) return '';
  return String(url).replace(/^http:\/\//i, 'https://').replace(/&edge=curl/gi, '');
}

function extractYear(raw) {
  if (!raw) return '';
  const m = String(raw).match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return m ? m[1] : '';
}

function stripHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncate(text, max = 900) {
  const clean = String(text || '').trim();
  if (clean.length <= max) return clean;
  return clean.slice(0, max - 1).trimEnd() + '…';
}

function dedupeLinks(links) {
  const seen = new Set();
  const out = [];
  for (const l of links || []) {
    if (!l || !l.url || !/^https?:\/\//i.test(l.url)) continue;
    const key = l.url.toLowerCase().replace(/\/$/, '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      label: String(l.label || '').trim() || new URL(l.url).hostname.replace(/^www\./, ''),
      url: httpsUrl(l.url),
      isFree: Boolean(l.isFree)
    });
  }
  return out;
}

async function fetchJson(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function mapCollectionTypeToArchiveMedia(collectionType) {
  if (collectionType === 'media') return '(mediatype:movies OR mediatype:audio)';
  if (collectionType === 'games') return 'mediatype:software';
  if (collectionType === 'books' || collectionType === 'comics' || collectionType === 'magazines') {
    return 'mediatype:texts';
  }
  return '';
}

/* ---------- 0. Optional Web Search Proxy (Google / Sampada / Total Kannada) ---------- */
async function searchWebProxy(query, { isbn = '', langCode = 'kn', collectionType = 'books' } = {}) {
  if (!METADATA_CONFIG.webSearchEndpoint) return [];
  const params = new URLSearchParams({
    q: query || isbn,
    isbn,
    lang: langCode,
    type: collectionType
  });
  const data = await fetchJson(`${METADATA_CONFIG.webSearchEndpoint}?${params.toString()}`, 9000);
  if (!data || !Array.isArray(data.results)) return [];

  return data.results.map((r) => {
    const lm = findLanguage(r.language || r.languageCode || langCode);
    return {
      source: r.source || 'Web Search',
      title: r.title || '',
      author: r.author || '',
      language: lm ? lm.name : (r.language || ''),
      languageCode: lm ? lm.code : (r.languageCode || ''),
      genre: r.genre || '',
      summary: r.summary ? truncate(stripHtml(r.summary)) : '',
      pages: r.pages ? String(r.pages) : '',
      year: extractYear(r.year),
      publisher: r.publisher || '',
      mrp: r.mrp || '',
      thumbnail: httpsUrl(r.thumbnail || ''),
      isbn: normalizeIsbn(r.isbn || isbn),
      resourceLinks: dedupeLinks(
        r.resourceLinks || (r.url ? [{ label: r.source || 'Web Result', url: r.url, isFree: false }] : [])
      ),
      openLibraryWorkKey: ''
    };
  });
}

/* ---------- 0b. Direct HTML / JSON-LD Page Parsers (CORS-dependent) ---------- */
async function searchParsedPages(query, { isbn = '', langCode = 'kn' } = {}) {
  const cleanIsbn = normalizeIsbn(isbn);
  const term = cleanIsbn || String(query || '').trim();
  if (!term) return [];

  const candidateUrls = [];
  if (cleanIsbn === '9788192523859') {
    candidateUrls.push('https://sampada.net/books/ajnatha');
  }
  if (/^[a-z0-9-]+$/i.test(term) && !/^\d+$/.test(term)) {
    candidateUrls.push(`https://sampada.net/books/${encodeURIComponent(term.toLowerCase())}`);
  }

  const settled = await Promise.allSettled(
    candidateUrls.map((url) => fetchBookPageMetadata(url))
  );

  const lm = findLanguage(langCode);
  const out = [];
  for (const s of settled) {
    if (s.status !== 'fulfilled' || !s.value) continue;
    const item = s.value;
    if (!item.title && !item.author && !item.isbn) continue;
    out.push({
      source: item.source || 'Direct Parser',
      title: item.title || '',
      author: item.author || '',
      language: item.language || (lm ? lm.name : ''),
      languageCode: item.languageCode || (lm ? lm.code : ''),
      genre: item.genre || '',
      summary: item.summary ? truncate(stripHtml(item.summary)) : '',
      pages: item.pages || '',
      year: extractYear(item.year),
      publisher: item.publisher || '',
      mrp: item.mrp || '',
      thumbnail: httpsUrl(item.thumbnail || ''),
      isbn: normalizeIsbn(item.isbn || cleanIsbn),
      resourceLinks: dedupeLinks(item.resourceLinks || []),
      openLibraryWorkKey: ''
    });
  }
  return out;
}

/* ---------- 1. Google Books ---------- */
async function searchGoogleBooks(query, { isbn = '', langCode = '' } = {}) {
  const q = isbn ? `isbn:${isbn}` : query;
  if (!q) return [];

  const urls = [];
  if (langCode && !isbn) {
    urls.push(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=${encodeURIComponent(langCode)}&maxResults=8`
    );
  }
  urls.push(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=8`
  );

  const collected = [];
  const seenIds = new Set();

  for (const url of urls) {
    const data = await fetchJson(url);
    if (!data || !Array.isArray(data.items)) continue;
    for (const vol of data.items) {
      if (!vol || seenIds.has(vol.id)) continue;
      seenIds.add(vol.id);
      const info = vol.volumeInfo || {};
      const access = vol.accessInfo || {};
      const sale = vol.saleInfo || {};
      const ids = Array.isArray(info.industryIdentifiers) ? info.industryIdentifiers : [];
      const isbn13 = ids.find((i) => i.type === 'ISBN_13')?.identifier || '';
      const isbn10 = ids.find((i) => i.type === 'ISBN_10')?.identifier || '';

      let mrp = '';
      if (sale.listPrice && sale.listPrice.amount != null) {
        const cur = sale.listPrice.currencyCode === 'INR' ? '₹' : `${sale.listPrice.currencyCode || ''} `;
        mrp = `${cur}${sale.listPrice.amount}`.trim();
      }

      const links = [];
      if (access.publicDomain || access.viewability === 'ALL_PAGES') {
        if (access.webReaderLink) {
          links.push({ label: 'Read Free (Google Books)', url: access.webReaderLink, isFree: true });
        }
        if (access.pdf?.isAvailable && access.pdf?.downloadLink) {
          links.push({ label: 'Download PDF (Google Books)', url: access.pdf.downloadLink, isFree: true });
        }
        if (access.epub?.isAvailable && access.epub?.downloadLink) {
          links.push({ label: 'Download EPUB (Google Books)', url: access.epub.downloadLink, isFree: true });
        }
      } else if (access.viewability === 'PARTIAL' && info.previewLink) {
        links.push({ label: 'Preview (Google Books)', url: info.previewLink, isFree: false });
      }

      const langMeta = findLanguage(info.language);
      collected.push({
        source: 'Google Books',
        title: info.title ? (info.subtitle ? `${info.title}: ${info.subtitle}` : info.title) : '',
        author: Array.isArray(info.authors) ? info.authors.join(', ') : '',
        language: langMeta ? langMeta.name : (info.language || ''),
        languageCode: langMeta ? langMeta.code : (info.language || ''),
        genre: Array.isArray(info.categories) ? info.categories.slice(0, 2).join(', ') : '',
        summary: info.description ? truncate(stripHtml(info.description)) : '',
        pages: info.pageCount ? String(info.pageCount) : '',
        year: extractYear(info.publishedDate),
        publisher: info.publisher || '',
        mrp,
        thumbnail: httpsUrl(info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || ''),
        isbn: isbn13 || isbn10 || isbn || '',
        resourceLinks: dedupeLinks(links),
        openLibraryWorkKey: ''
      });
    }
    if (collected.length >= 6) break;
  }

  return collected;
}

/* ---------- 2. Open Library ---------- */
async function lookupOpenLibraryIsbn(isbn) {
  const results = [];
  const data = await fetchJson(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&jscmd=data&format=json`
  );
  const entry = data && data[`ISBN:${isbn}`];
  const rawEdition = await fetchJson(`https://openlibrary.org/isbn/${encodeURIComponent(isbn)}.json`);

  if (!entry && !rawEdition) return results;

  let summary = '';
  let genre = '';
  let language = '';
  let languageCode = '';
  let workKey = '';

  if (rawEdition) {
    if (rawEdition.description) {
      summary = typeof rawEdition.description === 'string'
        ? rawEdition.description
        : (rawEdition.description.value || '');
    }
    if (Array.isArray(rawEdition.languages) && rawEdition.languages[0]?.key) {
      const code3 = rawEdition.languages[0].key.split('/').pop();
      const lm = findLanguage(code3);
      language = lm ? lm.name : '';
      languageCode = lm ? lm.code : '';
    }
    if (Array.isArray(rawEdition.works) && rawEdition.works[0]?.key) {
      workKey = rawEdition.works[0].key;
      const work = await fetchJson(`https://openlibrary.org${workKey}.json`);
      if (work) {
        if (!summary && work.description) {
          summary = typeof work.description === 'string' ? work.description : (work.description.value || '');
        }
        if (Array.isArray(work.subjects) && work.subjects.length) {
          genre = work.subjects.slice(0, 3).join(', ');
        }
      }
    }
  }

  if (!genre && Array.isArray(entry?.subjects) && entry.subjects.length) {
    genre = entry.subjects.slice(0, 3).map((s) => s.name).filter(Boolean).join(', ');
  }

  const links = [];
  if (entry?.url) {
    links.push({ label: 'Open Library Record', url: entry.url, isFree: false });
  }
  if (Array.isArray(entry?.ebooks)) {
    for (const eb of entry.ebooks) {
      if (eb.read_url) {
        links.push({
          label: eb.availability === 'full' ? 'Read Free (Open Library)' : 'Borrow / Preview (Open Library)',
          url: eb.read_url,
          isFree: eb.availability === 'full' || eb.availability === 'borrow'
        });
      }
      if (eb.preview_url && !eb.read_url) {
        links.push({ label: 'Preview (Open Library)', url: eb.preview_url, isFree: false });
      }
    }
  }
  if (rawEdition?.ocaid) {
    links.push({
      label: 'Read / Borrow on Archive.org',
      url: `https://archive.org/details/${rawEdition.ocaid}`,
      isFree: true
    });
  }

  const coverUrl = entry?.cover?.large || entry?.cover?.medium || entry?.cover?.small
    || (Array.isArray(rawEdition?.covers) && rawEdition.covers[0]
      ? `https://covers.openlibrary.org/b/id/${rawEdition.covers[0]}-L.jpg`
      : '');

  results.push({
    source: 'Open Library',
    title: entry?.title || rawEdition?.title || '',
    author: Array.isArray(entry?.authors) ? entry.authors.map((a) => a.name).filter(Boolean).join(', ') : '',
    language,
    languageCode,
    genre,
    summary: summary ? truncate(stripHtml(summary)) : '',
    pages: entry?.number_of_pages ? String(entry.number_of_pages) : (rawEdition?.number_of_pages ? String(rawEdition.number_of_pages) : ''),
    year: extractYear(entry?.publish_date || rawEdition?.publish_date),
    publisher: Array.isArray(entry?.publishers)
      ? entry.publishers.map((p) => p.name).filter(Boolean).join(', ')
      : (Array.isArray(rawEdition?.publishers) ? rawEdition.publishers.join(', ') : ''),
    mrp: '',
    thumbnail: httpsUrl(coverUrl),
    isbn,
    resourceLinks: dedupeLinks(links),
    openLibraryWorkKey: workKey
  });

  return results;
}

async function searchOpenLibrary(query, { langIso3 = '' } = {}) {
  const langClause = langIso3 ? `&language=${encodeURIComponent(langIso3)}` : '';
  const data = await fetchJson(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}${langClause}&limit=8`
  );
  let docs = data && Array.isArray(data.docs) ? data.docs : [];

  if (docs.length === 0 && langIso3) {
    const fallback = await fetchJson(
      `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=8`
    );
    docs = fallback && Array.isArray(fallback.docs) ? fallback.docs : [];
  }

  return docs.map((doc) => {
    const docLangIso = Array.isArray(doc.language) ? doc.language[0] : '';
    const langMeta = findLanguage(docLangIso);
    const links = [];
    if (Array.isArray(doc.ia) && doc.ia[0]) {
      const hasFull = doc.ebook_access === 'public' || doc.has_fulltext;
      links.push({
        label: hasFull ? 'Read Free on Archive.org' : 'Borrow on Archive.org',
        url: `https://archive.org/details/${doc.ia[0]}`,
        isFree: true
      });
    }
    if (doc.key) {
      links.push({
        label: 'Open Library',
        url: `https://openlibrary.org${doc.key}`,
        isFree: false
      });
    }

    const isbn = Array.isArray(doc.isbn)
      ? (doc.isbn.find((x) => x.length === 13) || doc.isbn[0] || '')
      : '';

    return {
      source: 'Open Library',
      title: doc.title || '',
      author: Array.isArray(doc.author_name) ? doc.author_name.slice(0, 3).join(', ') : '',
      language: langMeta ? langMeta.name : '',
      languageCode: langMeta ? langMeta.code : '',
      genre: Array.isArray(doc.subject) ? doc.subject.slice(0, 3).join(', ') : '',
      summary: '',
      pages: doc.number_of_pages_median ? String(doc.number_of_pages_median) : '',
      year: doc.first_publish_year ? String(doc.first_publish_year) : '',
      publisher: Array.isArray(doc.publisher) ? doc.publisher[0] || '' : '',
      mrp: '',
      thumbnail: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : '',
      isbn,
      resourceLinks: dedupeLinks(links),
      openLibraryWorkKey: doc.key || ''
    };
  });
}

/* ---------- 3. Internet Archive (Free Online Resources) ---------- */
export async function searchArchiveOrg({ title = '', author = '', isbn = '', langIso3 = '', collectionType = 'books' } = {}) {
  const cleanIsbn = normalizeIsbn(isbn);
  const parts = [];
  if (cleanIsbn) {
    const altIsbn = cleanIsbn.length === 13 ? isbn13To10(cleanIsbn) : isbn10To13(cleanIsbn);
    const isbnClause = altIsbn
      ? `(isbn:${cleanIsbn} OR isbn:${altIsbn} OR identifier:${cleanIsbn} OR identifier:${altIsbn})`
      : `(isbn:${cleanIsbn} OR identifier:${cleanIsbn})`;
    parts.push(isbnClause);
  } else {
    const cleanTitle = String(title || '').replace(/["()]/g, ' ').trim();
    if (!cleanTitle) return [];
    parts.push(`title:("${cleanTitle}")`);
    const cleanAuthor = String(author || '').split(',')[0].replace(/["()]/g, ' ').trim();
    if (cleanAuthor) {
      parts.push(`creator:("${cleanAuthor}")`);
    }
  }
  const mediaClause = mapCollectionTypeToArchiveMedia(collectionType);
  if (mediaClause && !cleanIsbn) {
    parts.push(mediaClause);
  }

  let q = parts.join(' AND ');
  let url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier,title,creator,year,language,description,publisher,mediatype,subject&rows=6&output=json`;
  let data = await fetchJson(url, 8500);
  let docs = data?.response?.docs || [];

  if (docs.length === 0 && !cleanIsbn && title) {
    const simpleTitle = String(title).replace(/["()]/g, ' ').trim();
    const looseParts = [simpleTitle];
    if (mediaClause) looseParts.push(mediaClause);
    if (langIso3) looseParts.push(`language:${langIso3}`);
    url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(looseParts.join(' AND '))}&fl[]=identifier,title,creator,year,language,description,publisher,mediatype,subject&rows=6&output=json`;
    data = await fetchJson(url, 8500);
    docs = data?.response?.docs || [];
  }

  if (docs.length === 0 && !cleanIsbn && title && langIso3) {
    const simpleTitle = String(title).replace(/["()]/g, ' ').trim();
    const looseParts = [simpleTitle];
    if (mediaClause) looseParts.push(mediaClause);
    url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(looseParts.join(' AND '))}&fl[]=identifier,title,creator,year,language,description,publisher,mediatype,subject&rows=5&output=json`;
    data = await fetchJson(url, 8500);
    docs = data?.response?.docs || [];
  }

  return docs
    .filter((d) => d && d.identifier)
    .map((d) => {
      const langVal = Array.isArray(d.language) ? d.language[0] : (d.language || '');
      const lm = findLanguage(langVal);
      const desc = Array.isArray(d.description) ? d.description[0] : (d.description || '');
      const subj = Array.isArray(d.subject) ? d.subject.slice(0, 3).join(', ') : (d.subject || '');
      const creator = Array.isArray(d.creator) ? d.creator.join(', ') : (d.creator || '');
      const publisher = Array.isArray(d.publisher) ? d.publisher[0] : (d.publisher || '');
      return {
        source: 'Archive.org',
        identifier: d.identifier,
        title: Array.isArray(d.title) ? d.title[0] : (d.title || d.identifier),
        author: creator,
        language: lm ? lm.name : String(langVal || ''),
        languageCode: lm ? lm.code : '',
        genre: subj,
        summary: desc ? truncate(stripHtml(desc)) : '',
        pages: '',
        year: extractYear(d.year),
        publisher: publisher || '',
        mrp: '',
        thumbnail: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
        isbn: cleanIsbn,
        resourceLinks: [
          {
            label: d.mediatype === 'movies'
              ? 'Watch Free on Archive.org'
              : d.mediatype === 'audio'
                ? 'Listen Free on Archive.org'
                : d.mediatype === 'software'
                  ? 'Archive.org Software Page'
                  : 'Read / Borrow Free on Archive.org',
            url: `https://archive.org/details/${d.identifier}`,
            isFree: true
          }
        ],
        openLibraryWorkKey: ''
      };
    });
}

/* ---------- 4. Project Gutenberg (Gutendex) ---------- */
async function searchGutendex(title) {
  if (!title) return [];
  const data = await fetchJson(`https://gutendex.com/books/?search=${encodeURIComponent(title)}`, 7000);
  if (!data || !Array.isArray(data.results)) return [];
  return data.results.slice(0, 4).map((b) => {
    const htmlUrl = b.formats?.['text/html'] || b.formats?.['application/epub+zip'] || `https://www.gutenberg.org/ebooks/${b.id}`;
    return {
      title: b.title || '',
      author: Array.isArray(b.authors) ? b.authors.map((a) => a.name).join(', ') : '',
      link: {
        label: 'Read Free (Project Gutenberg)',
        url: httpsUrl(htmlUrl),
        isFree: true
      }
    };
  });
}

/* ---------- 5. Language Wikipedia ---------- */
async function searchWikipediaByLang(query, langCode = 'kn') {
  if (!query) return [];
  const code = findLanguage(langCode)?.code || 'kn';
  const endpoint = `https://${code}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=extracts|pageimages|info&exintro=1&explaintext=1&inprop=url&pithumbsize=400&format=json&origin=*`;
  const data = await fetchJson(endpoint, 7500);
  const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
  if (!pages.length) return [];

  pages.sort((a, b) => (a.index || 99) - (b.index || 99));
  const langMeta = findLanguage(code);

  return pages.map((p) => ({
    source: `${langMeta ? langMeta.name : code.toUpperCase()} Wikipedia`,
    title: p.title || '',
    author: '',
    language: langMeta ? langMeta.name : '',
    languageCode: code,
    genre: '',
    summary: p.extract ? truncate(stripHtml(p.extract), 750) : '',
    pages: '',
    year: extractYear(p.extract),
    publisher: '',
    mrp: '',
    thumbnail: httpsUrl(p.thumbnail?.source || ''),
    isbn: '',
    resourceLinks: p.fullurl
      ? [{ label: `${langMeta ? langMeta.name : code.toUpperCase()} Wikipedia`, url: p.fullurl, isFree: true }]
      : [],
    openLibraryWorkKey: ''
  }));
}

/* ---------- Combined Search by ISBN ---------- */
/*
export async function searchByIsbn(rawIsbn, { preferredLang = 'Kannada', collectionType = 'books' } = {}) {
  const isbn = normalizeIsbn(rawIsbn);
  if (!isValidIsbn(isbn)) {
    throw new Error('Please enter a valid 10-digit or 13-digit ISBN.');
  }

  const altIsbn = isbn.length === 13 ? isbn13To10(isbn) : isbn10To13(isbn);
  const variants = altIsbn ? [isbn, altIsbn] : [isbn];
  const langMeta = findLanguage(preferredLang);

  const tasks = [
    searchWebProxy(isbn, { isbn, langCode: langMeta?.code || 'kn', collectionType }),
    searchParsedPages(isbn, { isbn, langCode: langMeta?.code || 'kn' }),
    ...variants.map((v) => searchGoogleBooks('', { isbn: v, langCode: langMeta?.code || '' })),
    ...variants.map((v) => lookupOpenLibraryIsbn(v)),
    searchArchiveOrg({ isbn, langIso3: langMeta?.iso3 || '', collectionType })
  ];

  const settled = await Promise.all(tasks);
  let combined = mergeCandidateList(settled.flat());

  combined = combined.map((item) => ({
    ...item,
    isbn: item.isbn || isbn
  }));

  if (combined.length > 0 && langMeta && langMeta.code !== 'en') {
    const top = combined[0];
    const wikiMatches = await searchWikipediaByLang(top.title || isbn, langMeta.code);
    if (wikiMatches.length > 0) {
      combined[0] = mergeItemFields(top, wikiMatches[0], { preferOverlayText: true });
    }
  }

  if (combined.length > 0 && !combined.some((r) => r.resourceLinks.some((l) => l.url.includes('archive.org')))) {
    const top = combined[0];
    const titleArchive = await searchArchiveOrg({
      title: top.title,
      author: top.author,
      langIso3: langMeta?.iso3 || '',
      collectionType
    });
    if (titleArchive.length > 0) {
      const extraLinks = titleArchive.slice(0, 2).flatMap((x) => x.resourceLinks);
      combined[0] = {
        ...top,
        resourceLinks: dedupeLinks([...top.resourceLinks, ...extraLinks])
      };
    }
  }

  return combined;
}
*/
export async function searchByIsbn(rawIsbn, { preferredLang = 'kn', collectionType = 'books' } = {}) {
  return engine.search({ isbn: rawIsbn, lang: preferredLang, collectionType });
}

/* ---------- Combined Search by Title ---------- */
/*
export async function searchByTitle(query, { preferredLang = 'Kannada', collectionType = 'books' } = {}) {
  const clean = String(query || '').trim();
  if (!clean) {
    throw new Error('Please enter a title to search.');
  }

  const langMeta = findLanguage(preferredLang);
  const langCode = langMeta?.code || '';
  const langIso3 = langMeta?.iso3 || '';

  const isBookLike = collectionType === 'books' || collectionType === 'comics' || collectionType === 'magazines';
  const tasks = [
    searchWebProxy(clean, { langCode: langCode || 'kn', collectionType }),
    searchParsedPages(clean, { langCode: langCode || 'kn' }),
    searchArchiveOrg({ title: clean, langIso3, collectionType })
  ];
  if (isBookLike) {
    tasks.push(searchGoogleBooks(clean, { langCode }));
    tasks.push(searchOpenLibrary(clean, { langIso3 }));
  }
  if (langCode && langCode !== 'en') {
    tasks.push(searchWikipediaByLang(clean, langCode));
  } else if (!isBookLike) {
    tasks.push(searchWikipediaByLang(clean, 'en'));
  }

  const settled = await Promise.all(tasks);
  let allResults = [];
  for (const list of settled) {
    allResults.push(...list);
  }

  if (langCode) {
    allResults.sort((a, b) => {
      const aMatch = a.languageCode === langCode ? 1 : 0;
      const bMatch = b.languageCode === langCode ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      const aFree = a.resourceLinks.some((l) => l.isFree) ? 1 : 0;
      const bFree = b.resourceLinks.some((l) => l.isFree) ? 1 : 0;
      return bFree - aFree;
    });
  }

  return allResults.slice(0, 16);
}
*/

export async function searchByTitle(query, { preferredLang = 'kn', collectionType = 'books' } = {}) {
  return engine.search({ query, lang: preferredLang, collectionType });
}

/* ---------- Enrich Selected Candidate / Existing Item ---------- */
/*
export async function enrichItemDetails(item, { preferredLang = 'Kannada', collectionType = 'books' } = {}) {
  const targetLang = findLanguage(preferredLang || item.language);
  const enriched = {
    ...item,
    resourceLinks: Array.isArray(item.resourceLinks) ? [...item.resourceLinks] : []
  };

  const tasks = [];

  if (item.openLibraryWorkKey && !enriched.summary) {
    tasks.push(
      fetchJson(`https://openlibrary.org${item.openLibraryWorkKey}.json`).then((work) => {
        if (!work) return;
        if (work.description && !enriched.summary) {
          const text = typeof work.description === 'string' ? work.description : work.description.value;
          if (text) enriched.summary = truncate(stripHtml(text));
        }
        if (Array.isArray(work.subjects) && work.subjects.length && !enriched.genre) {
          enriched.genre = work.subjects.slice(0, 3).join(', ');
        }
      })
    );
  }

  tasks.push(
    searchArchiveOrg({
      title: enriched.title,
      author: enriched.author,
      isbn: enriched.isbn,
      langIso3: targetLang?.iso3 || '',
      collectionType
    }).then((matches) => {
      const newLinks = matches.slice(0, 2).flatMap((m) => m.resourceLinks);
      enriched.resourceLinks = dedupeLinks([...enriched.resourceLinks, ...newLinks]);
      if (!enriched.thumbnail && matches[0]?.thumbnail) {
        enriched.thumbnail = matches[0].thumbnail;
      }
      if (!enriched.summary && matches[0]?.summary) {
        enriched.summary = matches[0].summary;
      }
    })
  );

  if (collectionType === 'books' && enriched.title) {
    tasks.push(
      searchGutendex(enriched.title).then((matches) => {
        const lowerTitle = enriched.title.toLowerCase();
        const close = matches.filter((m) =>
          m.title.toLowerCase().includes(lowerTitle.slice(0, Math.min(10, lowerTitle.length)))
        );
        if (close.length > 0) {
          enriched.resourceLinks = dedupeLinks([
            ...enriched.resourceLinks,
            ...close.slice(0, 2).map((c) => c.link)
          ]);
        }
      })
    );
  }

  if (targetLang && targetLang.code !== 'en' && enriched.title) {
    tasks.push(
      searchWikipediaByLang(enriched.title, targetLang.code).then((wiki) => {
        if (!wiki.length) return;
        const best = wiki[0];
        if (best.summary && (!enriched.summary || !hasNonAsciiScript(enriched.summary, targetLang.code))) {
          enriched.summary = best.summary;
        }
        if (best.thumbnail && !enriched.thumbnail) {
          enriched.thumbnail = best.thumbnail;
        }
        enriched.resourceLinks = dedupeLinks([...enriched.resourceLinks, ...best.resourceLinks]);
      })
    );
  }

  await Promise.allSettled(tasks);
  return enriched;
}
*/

export async function enrichItemDetails(item, { preferredLang = 'kn', collectionType = 'books' } = {}) {
  const results = await engine.search({
    query: item.title || '',
    isbn: item.isbn || '',
    lang: preferredLang || item.languageCode || 'kn',
    collectionType
  });
  const best = results[0];
  if (!best) return item;

  const linkMap = new Map((item.resourceLinks || []).map((l) => [l.url, l]));
  for (const l of best.resourceLinks || []) {
    if (l?.url && !linkMap.has(l.url)) linkMap.set(l.url, l);
  }

  return {
    ...item,
    title: item.title || best.title,
    author: item.author || best.author,
    language: item.language || best.language,
    genre: item.genre || best.genre,
    publisher: item.publisher || best.publisher,
    year: item.year || best.year,
    pages: item.pages || best.pages,
    mrp: item.mrp || best.mrp,
    summary: item.summary || best.summary,
    thumbnail: item.thumbnail || best.thumbnail,
    isbn: item.isbn || best.isbn,
    resourceLinks: [...linkMap.values()]
  };
}

function hasNonAsciiScript(text, langCode) {
  const ranges = {
    kn: /[\u0C80-\u0CFF]/,
    hi: /[\u0900-\u097F]/,
    mr: /[\u0900-\u097F]/,
    sa: /[\u0900-\u097F]/,
    ta: /[\u0B80-\u0BFF]/,
    te: /[\u0C00-\u0C7F]/,
    ml: /[\u0D00-\u0D7F]/,
    bn: /[\u0980-\u09FF]/,
    gu: /[\u0A80-\u0AFF]/,
    pa: /[\u0A00-\u0A7F]/,
    ur: /[\u0600-\u06FF]/,
    ja: /[\u3040-\u30FF\u4E00-\u9FAF]/
  };
  const re = ranges[langCode];
  return re ? re.test(text) : true;
}

function mergeItemFields(base, overlay, { preferOverlayText = false } = {}) {
  const pick = (a, b, preferB = false) => {
    if (preferB && b) return b;
    return a || b || '';
  };
  return {
    ...base,
    title: pick(base.title, overlay.title, preferOverlayText && Boolean(overlay.title)),
    author: pick(base.author, overlay.author),
    language: pick(base.language, overlay.language, preferOverlayText),
    languageCode: pick(base.languageCode, overlay.languageCode, preferOverlayText),
    genre: pick(base.genre, overlay.genre),
    summary: pick(base.summary, overlay.summary, preferOverlayText),
    pages: pick(base.pages, overlay.pages),
    year: pick(base.year, overlay.year),
    publisher: pick(base.publisher, overlay.publisher),
    mrp: pick(base.mrp, overlay.mrp),
    thumbnail: pick(base.thumbnail, overlay.thumbnail),
    isbn: pick(base.isbn, overlay.isbn),
    resourceLinks: dedupeLinks([...(base.resourceLinks || []), ...(overlay.resourceLinks || [])]),
    openLibraryWorkKey: pick(base.openLibraryWorkKey, overlay.openLibraryWorkKey)
  };
}

function mergeCandidateList(list) {
  if (list.length <= 1) return list;
  const merged = [];
  for (const item of list) {
    const existingIdx = merged.findIndex(
      (x) => (item.isbn && x.isbn && normalizeIsbn(item.isbn) === normalizeIsbn(x.isbn))
        || (item.title && x.title && item.title.toLowerCase() === x.title.toLowerCase() && item.source !== x.source)
    );
    if (existingIdx !== -1) {
      merged[existingIdx] = mergeItemFields(merged[existingIdx], item);
    } else {
      merged.push(item);
    }
  }
  return merged;
}
