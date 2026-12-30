/* =========================================================
   metadata.js — Language-Aware Search & Free Resource Lookup
   Sources: Google Books (keyed + 429 backoff), Open Library,
            Internet Archive, Wikipedia, Gutendex,
            Optional Search/Catalog Proxy (CORS-safe)
   Rule: Missing fields are always left blank ("").
   ========================================================= */

export const LANGUAGES = [
  { code: 'en', iso3: 'eng', name: 'English', native: 'English' },
  { code: 'kn', iso3: 'kan', name: 'Kannada', native: 'ಕನ್ನಡ' },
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

const config = {
  googleBooksApiKey: '',
  country: 'IN',
  // Backend endpoint expected to accept GET ?q=...&isbn=...&lang=...&type=...
  // and return { items: [...] } normalized to the same candidate shape.
  searchProxyUrl: '',
  cacheTtlMs: 1000 * 60 * 30, // 30 min
  googleBooksCooldownMs: 1000 * 60 * 5
};

const responseCache = new Map();
let googleBooksBlockedUntil = 0;

export function configureMetadata(options = {}) {
  if (typeof options.googleBooksApiKey === 'string') {
    config.googleBooksApiKey = options.googleBooksApiKey.trim();
  }
  if (typeof options.country === 'string' && options.country.trim()) {
    config.country = options.country.trim().toUpperCase();
  }
  if (typeof options.searchProxyUrl === 'string') {
    config.searchProxyUrl = options.searchProxyUrl.trim().replace(/\/+$/, '');
  }
  if (typeof options.cacheTtlMs === 'number' && options.cacheTtlMs >= 0) {
    config.cacheTtlMs = options.cacheTtlMs;
  }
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

export function normalizeIsbn(raw) {
  return String(raw || '').replace(/[^0-9Xx]/g, '').toUpperCase();
}

export function isValidIsbn(raw) {
  const clean = normalizeIsbn(raw);
  return clean.length === 10 || clean.length === 13;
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, timeoutMs = 8000, { retries = 2, cacheKey = '' } = {}) {
  const key = cacheKey || url;
  if (config.cacheTtlMs > 0) {
    const cached = responseCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries) {
          const jitter = Math.floor(Math.random() * 250);
          await sleep(400 * (attempt + 1) + jitter);
          continue;
        }
        return { __status: res.status };
      }
      if (!res.ok) return null;
      const json = await res.json();
      if (config.cacheTtlMs > 0) {
        responseCache.set(key, { value: json, expiresAt: Date.now() + config.cacheTtlMs });
      }
      return json;
    } catch {
      if (attempt < retries) {
        await sleep(300 * (attempt + 1));
        continue;
      }
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function mapCollectionTypeToArchiveMedia(collectionType) {
  if (collectionType === 'media') return '(mediatype:movies OR mediatype:audio)';
  if (collectionType === 'games') return 'mediatype:software';
  if (collectionType === 'books' || collectionType === 'comics' || collectionType === 'magazines') {
    return 'mediatype:texts';
  }
  return '';
}

function normalizeExternalCandidate(raw = {}) {
  const langMeta = findLanguage(raw.languageCode || raw.language);
  const mrpRaw = raw.mrp;
  let mrp = '';
  if (typeof mrpRaw === 'number' && Number.isFinite(mrpRaw)) {
    mrp = `₹${mrpRaw}`;
  } else if (typeof mrpRaw === 'string' && mrpRaw.trim()) {
    mrp = mrpRaw.trim();
  }

  return {
    source: String(raw.source || 'Web Search').trim(),
    title: String(raw.title || '').trim(),
    author: Array.isArray(raw.authors) ? raw.authors.join(', ') : String(raw.author || '').trim(),
    language: langMeta ? langMeta.name : String(raw.language || '').trim(),
    languageCode: langMeta ? langMeta.code : String(raw.languageCode || '').trim(),
    genre: Array.isArray(raw.categories) ? raw.categories.slice(0, 2).join(', ') : String(raw.genre || '').trim(),
    summary: raw.summary ? truncate(stripHtml(raw.summary)) : '',
    pages: raw.pages ? String(raw.pages) : '',
    year: extractYear(raw.year || raw.publishedDate),
    publisher: String(raw.publisher || '').trim(),
    mrp,
    thumbnail: httpsUrl(raw.thumbnail || raw.coverUrl || ''),
    isbn: normalizeIsbn(raw.isbn || ''),
    resourceLinks: dedupeLinks(raw.resourceLinks || raw.links || []),
    openLibraryWorkKey: String(raw.openLibraryWorkKey || '').trim()
  };
}

/* ---------- 0. Optional Backend Search / Catalog Proxy ---------- */
async function searchViaProxy({ query = '', isbn = '', author = '', langCode = '', collectionType = 'books' } = {}) {
  if (!config.searchProxyUrl) return [];
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (isbn) params.set('isbn', normalizeIsbn(isbn));
  if (author) params.set('author', author);
  if (langCode) params.set('lang', langCode);
  if (collectionType) params.set('type', collectionType);

  const url = `${config.searchProxyUrl}?${params.toString()}`;
  const data = await fetchJson(url, 9500, { retries: 1 });
  const items = Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []);
  return items.map(normalizeExternalCandidate).filter((x) => x.title || x.isbn);
}

/* ---------- 1. Google Books ---------- */
async function searchGoogleBooks(query, { isbn = '', langCode = '' } = {}) {
  if (Date.now() < googleBooksBlockedUntil) return [];

  const q = isbn ? `isbn:${isbn}` : query;
  if (!q) return [];

  const keyParam = config.googleBooksApiKey ? `&key=${encodeURIComponent(config.googleBooksApiKey)}` : '';
  const countryParam = config.country ? `&country=${encodeURIComponent(config.country)}` : '';

  const urls = [];
  if (langCode && !isbn) {
    urls.push(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&langRestrict=${encodeURIComponent(langCode)}${countryParam}&maxResults=8${keyParam}`
    );
  }
  urls.push(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}${countryParam}&maxResults=8${keyParam}`
  );

  const collected = [];
  const seenIds = new Set();

  for (const url of urls) {
    const data = await fetchJson(url, 8000, { retries: config.googleBooksApiKey ? 2 : 1 });
    if (data && data.__status === 429) {
      googleBooksBlockedUntil = Date.now() + config.googleBooksCooldownMs;
      break;
    }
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
  if (entry?.url) links.push({ label: 'Open Library Record', url: entry.url, isFree: false });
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
      links.push({ label: 'Open Library', url: `https://openlibrary.org${doc.key}`, isFree: false });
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

/* ---------- 3. Internet Archive ---------- */
export async function searchArchiveOrg({ title = '', author = '', isbn = '', langIso3 = '', collectionType = 'books' } = {}) {
  const cleanIsbn = normalizeIsbn(isbn);
  const parts = [];
  if (cleanIsbn) {
    parts.push(`(isbn:${cleanIsbn} OR identifier:${cleanIsbn})`);
  } else {
    const cleanTitle = String(title || '').replace(/["()]/g, ' ').trim();
    if (!cleanTitle) return [];
    parts.push(`title:("${cleanTitle}")`);
    const cleanAuthor = String(author || '').split(',')[0].replace(/["()]/g, ' ').trim();
    if (cleanAuthor) parts.push(`creator:("${cleanAuthor}")`);
  }
  const mediaClause = mapCollectionTypeToArchiveMedia(collectionType);
  if (mediaClause && !cleanIsbn) parts.push(mediaClause);

  let url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(parts.join(' AND '))}&fl[]=identifier,title,creator,year,language,description,publisher,mediatype,subject&rows=6&output=json`;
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
      link: { label: 'Read Free (Project Gutenberg)', url: httpsUrl(htmlUrl), isFree: true }
    };
  });
}

/* ---------- 5. Language Wikipedia ---------- */
async function searchWikipediaByLang(query, langCode = 'en') {
  if (!query) return [];
  const code = findLanguage(langCode)?.code || 'en';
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
export async function searchByIsbn(rawIsbn, { preferredLang = '', collectionType = 'books' } = {}) {
  const isbn = normalizeIsbn(rawIsbn);
  if (!isValidIsbn(isbn)) {
    throw new Error('Please enter a valid 10-digit or 13-digit ISBN.');
  }

  const langMeta = findLanguage(preferredLang);
  const [gbResults, olResults, iaResults, proxyResults] = await Promise.all([
    searchGoogleBooks('', { isbn, langCode: langMeta?.code || '' }),
    lookupOpenLibraryIsbn(isbn),
    searchArchiveOrg({ isbn, langIso3: langMeta?.iso3 || '', collectionType }),
    searchViaProxy({ isbn, langCode: langMeta?.code || '', collectionType })
  ]);

  let combined = mergeCandidateList([...proxyResults, ...olResults, ...gbResults, ...iaResults]);

  if (combined.length > 0 && langMeta && langMeta.code !== 'en') {
    const top = combined[0];
    const wikiMatches = await searchWikipediaByLang(top.title || isbn, langMeta.code);
    if (wikiMatches.length > 0) {
      combined[0] = mergeItemFields(top, wikiMatches[0], { preferOverlayText: true });
    }
  }

  return combined;
}

/* ---------- Combined Search by Title ---------- */
export async function searchByTitle(query, { preferredLang = '', collectionType = 'books' } = {}) {
  const clean = String(query || '').trim();
  if (!clean) {
    throw new Error('Please enter a title to search.');
  }

  const langMeta = findLanguage(preferredLang);
  const langCode = langMeta?.code || '';
  const langIso3 = langMeta?.iso3 || '';
  const isBookLike = collectionType === 'books' || collectionType === 'comics' || collectionType === 'magazines';

  const tasks = [
    searchArchiveOrg({ title: clean, langIso3, collectionType }),
    searchViaProxy({ query: clean, langCode, collectionType })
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

  const settled = await Promise.allSettled(tasks);
  let allResults = [];
  for (const res of settled) {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      allResults.push(...res.value);
    }
  }

  allResults = mergeCandidateList(allResults);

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

/* ---------- Enrich Selected Candidate / Existing Item ---------- */
export async function enrichItemDetails(item, { preferredLang = '', collectionType = 'books' } = {}) {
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
      if (!enriched.thumbnail && matches[0]?.thumbnail) enriched.thumbnail = matches[0].thumbnail;
      if (!enriched.summary && matches[0]?.summary) enriched.summary = matches[0].summary;
    })
  );

  if (config.searchProxyUrl && (!enriched.summary || !enriched.publisher || !enriched.pages || !enriched.mrp || !enriched.thumbnail)) {
    tasks.push(
      searchViaProxy({
        query: enriched.title,
        isbn: enriched.isbn,
        author: enriched.author,
        langCode: targetLang?.code || '',
        collectionType
      }).then((matches) => {
        if (!matches.length) return;
        const merged = mergeItemFields(enriched, matches[0]);
        Object.assign(enriched, merged);
      })
    );
  }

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
        if (best.thumbnail && !enriched.thumbnail) enriched.thumbnail = best.thumbnail;
        enriched.resourceLinks = dedupeLinks([...enriched.resourceLinks, ...best.resourceLinks]);
      })
    );
  }

  await Promise.allSettled(tasks);
  return enriched;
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

export function buildGoogleSearchUrl(query, { isbn = '', preferredLang = '' } = {}) {
  const cleanIsbn = normalizeIsbn(isbn);
  const langMeta = findLanguage(preferredLang);
  let q = '';

  if (cleanIsbn) {
    q = `"${cleanIsbn}" book`;
  } else {
    const base = String(query || '').trim();
    if (!base) return '';
    q = langMeta?.code === 'kn'
      ? `${base} kannada book goodreads OR harivubooks OR kannadapustaka`
      : `${base} book`;
  }

  return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

