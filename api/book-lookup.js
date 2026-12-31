// my-library/api/book-lookup.js
const PRIORITY_DOMAINS = [
  'totalkannada.com',
  'sapnaonline.com',
  'sampada.net',
  'goodreads.com',
  'amazon.in',
  'flipkart.com',
  'openlibrary.org',
  'archive.org',
  'wikipedia.org'
];

const STORE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'kn,en-IN;q=0.9,en;q=0.8'
};

const BLOCKED_PATH_RE = /\/(index|authors|publishers|search|category|categories|tags|login|cart)(\/|$|\?)/i;
const JUNK_TITLE_RE = /ಕನ್ನಡ ಪುಸ್ತಕ ಸೂಚಿ|ಹೊಸ ಚಿಗುರು, ಹಳೆ ಬೇರು/i;

function normalizeIsbn(raw = '') {
  return String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
}

function isValidIsbn10(isbn) {
  if (!/^\d{9}[\dX]$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += (10 - i) * Number(isbn[i]);
  const check = sum % 11 === 10 ? 'X' : String(sum % 11);
  return isbn[9] === check;
}

function isValidIsbn13(isbn) {
  if (!/^(978|979)\d{10}$/.test(isbn)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(isbn[i]) * (i % 2 === 0 ? 1 : 3);
  return String((10 - (sum % 10)) % 10) === isbn[12];
}

function isbnVariants(raw = '') {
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
  } else if (clean) {
    out.add(clean);
  }
  return [...out];
}

function cleanText(raw = '') {
  return String(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanCoverUrl(url = '', baseUrl = '') {
  if (!url) return '';
  let abs = url;
  try {
    abs = new URL(url, baseUrl).toString().replace(/^http:/i, 'https:');
  } catch {
    return '';
  }
  if (/og-default|placeholder|no-image|no_image|blank\.(png|jpg|jpeg|webp)/i.test(abs)) {
    return '';
  }
  return abs;
}

function getSourceLabel(url = '') {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('sampada')) return 'Sampada';
    if (host.includes('totalkannada')) return 'Total Kannada';
    if (host.includes('sapnaonline')) return 'SapnaOnline';
    if (host.includes('goodreads')) return 'Goodreads';
    if (host.includes('amazon.')) return 'Amazon';
    if (host.includes('archive.org')) return 'Archive.org';
    if (host.includes('wikipedia.org')) return 'Wikipedia';
    return host;
  } catch {
    return 'Web Search';
  }
}

function domainScore(url = '') {
  try {
    const host = new URL(url).hostname.toLowerCase();
    const idx = PRIORITY_DOMAINS.findIndex((d) => host === d || host.endsWith(`.${d}`));
    return idx === -1 ? 99 : idx;
  } catch {
    return 100;
  }
}

function extractJsonLdBook(html = '') {
  const matches = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1].trim());
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const n of nodes) {
        const list = n?.['@graph'] && Array.isArray(n['@graph']) ? n['@graph'] : [n];
        const book = list.find((item) => {
          const t = item?.['@type'];
          const types = Array.isArray(t) ? t : [t];
          return types.some((x) => ['Book', 'Product', 'CreativeWork'].includes(String(x)));
        });
        if (book) return book;
      }
    } catch {
      // Ignore malformed JSON-LD
    }
  }
  return null;
}

function extractMeta(html = '', prop) {
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
  return cleanText(html.match(re1)?.[1] || html.match(re2)?.[1] || '');
}

function extractTableFields(html = '') {
  const fields = {};
  const rowRe = /<tr[^>]*>[\s\S]*?<t[hd][^>]*>([\s\S]*?)<\/t[hd]>\s*<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<\/tr>/gi;
  let m;
  while ((m = rowRe.exec(html)) !== null) {
    const key = cleanText(m[1]).toLowerCase();
    const val = cleanText(m[2]);
    if (key && val && !fields[key]) fields[key] = val;
  }
  return fields;
}

function pickField(fields, keys = []) {
  for (const k of keys) {
    for (const [fk, fv] of Object.entries(fields)) {
      if (fk.includes(k)) return fv;
    }
  }
  return '';
}

function extractYear(raw = '') {
  const m = String(raw).match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return m ? m[1] : '';
}

function isJunkBookPage(url = '', title = '', html = '', requestedIsbn = '') {
  if (BLOCKED_PATH_RE.test(url)) return true;
  if (JUNK_TITLE_RE.test(title)) return true;
  if (requestedIsbn && html) {
    const variants = isbnVariants(requestedIsbn);
    const compactHtml = String(html).replace(/[^0-9Xx]/g, '').toUpperCase();
    if (!variants.some((v) => compactHtml.includes(v))) return true;
  }
  return false;
}

async function fetchText(url, options = {}, timeoutMs = 7000) {
  const res = await fetchTextDebug(url, options, timeoutMs);
  return res.ok ? res.html : null;
}

async function fetchTextDebug(url, options = {}, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: {
        ...STORE_HEADERS,
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'same-origin',
        ...(options.headers || {})
      }
    });
    const html = res.ok ? await res.text() : '';
    return { ok: res.ok, status: res.status, html, finalUrl: res.url || url, error: '' };
  } catch (err) {
    return { ok: false, status: 0, html: '', finalUrl: url, error: err?.name || 'fetch_error' };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- Direct Storefront Priority Chain (Total Kannada -> SapnaOnline) ---------- */
function parseTotalKannadaUrlHints(url = '') {
  try {
    const u = new URL(url);
    const rawName = u.searchParams.get('product-name') || '';
    const [left, right] = rawName.split('|').map((s) => s.trim());
    const imprintMatch = (right || '').match(/\(([^)]+)\)\s*$/);
    return {
      title: left || '',
      author: (right || '').replace(/\([^)]*\)\s*$/, '').trim(),
      publisher: imprintMatch ? imprintMatch[1].trim() : ''
    };
  } catch {
    return { title: '', author: '', publisher: '' };
  }
}

function parseSapnaUrlHints(url = '') {
  try {
    const slug = new URL(url).pathname.split('/').pop() || '';
    const isbn13 = slug.match(/(?:^|-)(97[89]\d{10})(?=-|$)/)?.[1] || '';
    const withoutIsbns = slug
      .replace(/-(?:97[89]\d{10})(?=-|$)/g, '')
      .replace(/-(?:\d{9}[\dXx])(?=-|$)/g, '');
    const parts = withoutIsbns.split('-').filter(Boolean);
    const titleGuess = parts.length > 2 ? parts.slice(0, -2).join(' ') : parts.join(' ');
    return { title: titleGuess, isbn: isbn13 };
  } catch {
    return { title: '', isbn: '' };
  }
}

function extractLabeledSections(html = '') {
  const kv = extractTableFields(html);
  const sections = {};

  const dtDdRe = /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi;
  for (const m of html.matchAll(dtDdRe)) {
    const k = cleanText(m[1]).toLowerCase();
    const v = cleanText(m[2]);
    if (k && v && !kv[k]) kv[k] = v;
  }

  const blockRe = /<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>([\s\S]{0,2500}?)(?=<h[1-6][^>]*>|$)/gi;
  for (const m of html.matchAll(blockRe)) {
    const heading = cleanText(m[1]).toLowerCase();
    const body = cleanText(m[2]);
    if (heading && body && !sections[heading]) sections[heading] = body;
  }

  return {
    author: pickField(kv, ['author', 'writer']),
    publisher: pickField(kv, ['publisher', 'imprint']),
    year: extractYear(pickField(kv, ['publication year', 'publishing date', 'publish date', 'year'])),
    pages: pickField(kv, ['number of pages', 'pages']).replace(/[^\d]/g, ''),
    mrp: pickField(kv, ['mrp', 'price']),
    isbn: normalizeIsbn(pickField(kv, ['isbn-13', 'isbn13', 'isbn'])),
    language: pickField(kv, ['language']),
    summary:
      sections['product description'] ||
      sections['book summary'] ||
      sections['description'] ||
      sections['summary'] ||
      ''
  };
}

function extractStoreTextFallbacks(html = '', isTotal = true) {
  const text = cleanText(html);
  const pick = (re) => cleanText(text.match(re)?.[1] || '');

  const author = pick(
    isTotal
      ? /\bAuthor\s*:?\s*([^|]{2,80}?)(?=\s+(?:Number of Pages|Pages|Publisher|Publication Year|ISBN|Language|General|Book Details|Product Description|MRP|₹|$))/i
      : /\bby\s+([A-Z][A-Za-z.\s'-]{2,60}?)(?=\s+(?:Publisher|Publishing Date|Book Summary|Product Details|Language|ISBN|MRP|₹|\||$))/i
  );

  const publisher = pick(
    /\bPublisher\s*:?\s*([^|]{2,70}?)(?=\s+(?:Publication Year|Publishing Date|Publish Date|Author|Number of Pages|Pages|ISBN|Language|General|Binding|MRP|₹|$))/i
  );

  const year = extractYear(
    pick(/\b(?:Publication Year|Publishing Date|Publish Date)\s*:?\s*([A-Za-z0-9,\s-]{4,25})/i)
  );

  const pages = pick(/\b(?:Number of Pages|No\.?\s*of\s*Pages|Pages)\s*:?\s*(\d{2,4})\b/i);

  const mrp = pick(/\bMRP\s*:?\s*(₹\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?)/i);

  const isbn = normalizeIsbn(
    pick(/\b(?:ISBN-13|ISBN13|ISBN)\s*:?\s*(97[89][-\s]?(?:\d[-\s]?){10}|(?:\d[-\s]?){9}[\dXx])/i)
  );

  const language = pick(/\bLanguage\s*:?\s*(Kannada|English|Hindi|Tamil|Telugu|Malayalam|Sanskrit)\b/i);

  const summaryBlock = html.match(
    /(?:Product Description|Book Summary)[\s\S]{0,400}?<(?:p|div)[^>]*>([\s\S]{20,2500}?)<\/(?:p|div)>/i
  )?.[1] || '';

  return {
    author,
    publisher,
    year,
    pages,
    mrp,
    isbn,
    language,
    summary: cleanText(summaryBlock)
  };
}

function extractFirstProductLink(html, baseUrl, pattern) {
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    try {
      const abs = new URL(m[1], baseUrl).toString();
      if (BLOCKED_PATH_RE.test(abs)) continue;
      if (pattern.test(abs)) return abs;
    } catch {
      // ignore malformed href
    }
  }
  return '';
}

function hasRichBookMetadata(rec) {
  if (!rec) return false;
  return Boolean(rec.author || rec.publisher || rec.summary || rec.thumbnail || rec.pages || rec.year);
}

function mergeBookRecords(primary, secondary) {
  if (!primary) return secondary || null;
  if (!secondary) return primary;

  const linkMap = new Map((primary.resourceLinks || []).map((l) => [l.url, l]));
  for (const l of secondary.resourceLinks || []) {
    if (l?.url && !linkMap.has(l.url)) linkMap.set(l.url, l);
  }

  return {
    ...primary,
    title: primary.title || secondary.title || '',
    author: primary.author || secondary.author || '',
    language: primary.language || secondary.language || '',
    languageCode: primary.languageCode || secondary.languageCode || '',
    genre: primary.genre || secondary.genre || '',
    publisher: primary.publisher || secondary.publisher || '',
    year: primary.year || secondary.year || '',
    pages: primary.pages || secondary.pages || '',
    mrp: primary.mrp || secondary.mrp || '',
    summary: (primary.summary && primary.summary.length >= 60)
      ? primary.summary
      : (secondary.summary || primary.summary || ''),
    thumbnail: primary.thumbnail || secondary.thumbnail || '',
    isbn: primary.isbn || secondary.isbn || '',
    resourceLinks: [...linkMap.values()]
  };
}

async function fetchStoreBook(store, { query = '', isbn = '', lang = 'kn', debug = null }) {
  const term = normalizeIsbn(isbn) || query.trim();
  if (!term) return null;

  const isTotal = store === 'totalkannada';
  const searchUrl = isTotal
    ? `https://www.totalkannada.com/search-products?q=${encodeURIComponent(term)}`
    : `https://www.sapnaonline.com/search?keyword=${encodeURIComponent(term)}`;

  // Step 1: Search URL -> first product link
  const sRes = await fetchTextDebug(searchUrl, { headers: STORE_HEADERS }, 6500);
  if (debug) {
    debug.push({
      store,
      step: 1,
      url: searchUrl,
      status: sRes.status,
      htmlLen: sRes.html.length,
      error: sRes.error
    });
  }
  if (!sRes.ok || !sRes.html) return null;

  const linkPattern = isTotal
    ? /totalkannada\.com\/products\/[^/?#]+\.html/i
    : /sapnaonline\.com\/books\/[^/?#]+/i;

  const productUrl = extractFirstProductLink(sRes.html, searchUrl, linkPattern);
  if (!productUrl) return null;

  // Step 2: Product URL -> fetch details
  const pRes = await fetchTextDebug(
    productUrl,
    { headers: { ...STORE_HEADERS, Referer: searchUrl } },
    7000
  );
  if (debug) {
    debug.push({
      store,
      step: 2,
      url: productUrl,
      status: pRes.status,
      htmlLen: pRes.html.length,
      error: pRes.error
    });
  }
  if (!pRes.ok || !pRes.html) return null;

  const pageHtml = pRes.html;
  const ld = extractJsonLdBook(pageHtml);
  const parsed = extractLabeledSections(pageHtml);
  const textFallback = extractStoreTextFallbacks(pageHtml, isTotal);
  const hints = isTotal ? parseTotalKannadaUrlHints(productUrl) : parseSapnaUrlHints(productUrl);

  const rawTitle = cleanText(
    ld?.name ||
    extractMeta(pageHtml, 'og:title') ||
    pageHtml.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ||
    hints.title ||
    ''
  );
  if (!rawTitle || JUNK_TITLE_RE.test(rawTitle)) return null;

  const [titlePart, authorPart] = rawTitle.includes(' | ')
    ? rawTitle.split(' | ').map((s) => s.trim())
    : rawTitle.includes(' by ')
      ? rawTitle.split(/\s+by\s+/i).map((s) => s.trim())
      : [rawTitle, ''];

  const author = cleanText(
    (Array.isArray(ld?.author) ? ld.author.map((a) => a?.name || a).join(', ') : ld?.author?.name || ld?.author) ||
    parsed.author ||
    textFallback.author ||
    hints.author ||
    authorPart ||
    ''
  );

  const resolvedIsbn = normalizeIsbn(ld?.isbn || parsed.isbn || textFallback.isbn || hints.isbn || isbn);
  if (isbn && resolvedIsbn && !isbnVariants(isbn).includes(resolvedIsbn)) {
    return null;
  }

  const offers = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers;
  const ldPrice = offers?.price != null
    ? `${offers.priceCurrency === 'INR' ? '₹' : `${offers.priceCurrency || ''} `}${offers.price}`.trim()
    : '';

  const rawThumb = Array.isArray(ld?.image) ? ld.image[0] : (ld?.image || extractMeta(pageHtml, 'og:image') || '');
  const langRaw = parsed.language || textFallback.language || ld?.inLanguage || (lang === 'kn' ? 'Kannada' : '');
  const isKannada = /kannada|\bkn\b/i.test(langRaw) || /[\u0C80-\u0CFF]/.test(rawTitle);

  return {
    source: isTotal ? 'Total Kannada' : 'SapnaOnline',
    title: titlePart || rawTitle,
    author,
    language: isKannada ? 'Kannada' : langRaw,
    languageCode: isKannada ? 'kn' : lang,
    genre: cleanText(Array.isArray(ld?.genre) ? ld.genre.join(', ') : (ld?.genre || '')),
    publisher: cleanText((ld?.publisher?.name || ld?.publisher) || parsed.publisher || textFallback.publisher || hints.publisher || ''),
    year: extractYear(ld?.datePublished || parsed.year || textFallback.year),
    pages: cleanText(ld?.numberOfPages || parsed.pages || textFallback.pages),
    mrp: cleanText(ldPrice || parsed.mrp || textFallback.mrp),
    summary: cleanText(parsed.summary || textFallback.summary || ld?.description || extractMeta(pageHtml, 'og:description') || ''),
    thumbnail: cleanCoverUrl(rawThumb, productUrl),
    isbn: resolvedIsbn,
    resourceLinks: [{ label: isTotal ? 'Total Kannada' : 'SapnaOnline', url: productUrl, isFree: false }]
  };
}

/* ---------- Engine 1: DuckDuckGo HTML (No API Key Required) ---------- */
async function searchDuckDuckGo(query) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  const html = await fetchText(url, {}, 7500);
  if (!html) return [];

  const hits = [];
  const blockRe = /<a[^>]*class=["'][^"']*result__a[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = blockRe.exec(html)) !== null && hits.length < 8) {
    let href = m[1];
    try {
      const parsed = new URL(href, 'https://html.duckduckgo.com');
      if (parsed.searchParams.get('uddg')) {
        href = decodeURIComponent(parsed.searchParams.get('uddg'));
      }
    } catch {
      // keep raw href
    }
    if (!/^https?:\/\//i.test(href) || BLOCKED_PATH_RE.test(href)) continue;
    const title = cleanText(m[2]);
    const tail = html.slice(m.index, m.index + 900);
    const snippetMatch = tail.match(/class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)
      || tail.match(/class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    hits.push({
      url: href,
      title,
      snippet: snippetMatch ? cleanText(snippetMatch[1]) : '',
      engine: 'DuckDuckGo'
    });
  }
  return hits;
}

/* ---------- Engine 2: Google via Serper (Optional SERPER_API_KEY) ---------- */
async function searchSerper(query, lang = 'kn') {
  const apiKey = process.env.SERPER_API_KEY;
  if (!apiKey) return [];
  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        q: query,
        gl: 'in',
        hl: lang === 'kn' ? 'kn' : 'en',
        num: 8
      })
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.organic || [])
      .filter((item) => item.link && /^https?:\/\//i.test(item.link) && !BLOCKED_PATH_RE.test(item.link))
      .map((item) => ({
        url: item.link,
        title: cleanText(item.title || ''),
        snippet: cleanText(item.snippet || ''),
        engine: 'Google'
      }));
  } catch {
    return [];
  }
}

/* ---------- Engine 3: Google / Bing / DuckDuckGo via SerpApi (Optional SERPAPI_KEY) ---------- */
async function searchSerpApi(query, engine = 'bing') {
  const apiKey = process.env.SERPAPI_KEY;
  if (!apiKey) return [];
  try {
    const url = `https://serpapi.com/search.json?engine=${encodeURIComponent(engine)}&q=${encodeURIComponent(query)}&api_key=${encodeURIComponent(apiKey)}`;
    const text = await fetchText(url, {}, 8000);
    if (!text) return [];
    const data = JSON.parse(text);
    return (data.organic_results || [])
      .filter((item) => item.link && /^https?:\/\//i.test(item.link) && !BLOCKED_PATH_RE.test(item.link))
      .slice(0, 6)
      .map((item) => ({
        url: item.link,
        title: cleanText(item.title || ''),
        snippet: cleanText(item.snippet || ''),
        engine: engine.charAt(0).toUpperCase() + engine.slice(1)
      }));
  } catch {
    return [];
  }
}

/* ---------- Enrich a single URL with JSON-LD / Meta / HTML table data ---------- */
async function enrichCandidate(hit, fallbackIsbn = '', defaultLang = 'Kannada') {
  if (BLOCKED_PATH_RE.test(hit.url) || JUNK_TITLE_RE.test(hit.title)) return null;

  const html = await fetchText(hit.url, {}, 6500);
  const sourceLabel = getSourceLabel(hit.url);
  const isFree = /archive\.org|gutenberg\.org|wikipedia\.org/i.test(hit.url);

  if (html) {
    const ld = extractJsonLdBook(html);
    const kv = extractTableFields(html);
    const offers = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers;
    const ldPrice = offers?.price != null
      ? `${offers.priceCurrency === 'INR' ? '₹' : `${offers.priceCurrency || ''} `}${offers.price}`.trim()
      : '';

    const title = cleanText(ld?.name || extractMeta(html, 'og:title') || hit.title || '');
    if (title) {
      if (isJunkBookPage(hit.url, title, html, fallbackIsbn)) return null;

      const isbnMatch = html.match(/\b(?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx]\b/);
      const langRaw = cleanText(ld?.inLanguage || pickField(kv, ['language']) || defaultLang);
      const isKn = /kannada|\bkn\b/i.test(langRaw) || /[\u0C80-\u0CFF]/.test(title + (hit.snippet || ''));
      const rawThumb = Array.isArray(ld?.image) ? ld.image[0] : (ld?.image || extractMeta(html, 'og:image') || '');

      return {
        source: `${sourceLabel} (${hit.engine})`,
        title,
        author: cleanText(
          (Array.isArray(ld?.author)
            ? ld.author.map((a) => a?.name || a).filter(Boolean).join(', ')
            : (ld?.author?.name || ld?.author || ''))
          || pickField(kv, ['author', 'writer', 'creator'])
        ),
        publisher: cleanText(
          (ld?.publisher?.name || ld?.publisher || '')
          || pickField(kv, ['publisher', 'prakashana', 'imprint'])
        ),
        year: extractYear(ld?.datePublished || pickField(kv, ['publication year', 'year', 'published'])),
        pages: cleanText(ld?.numberOfPages || pickField(kv, ['pages', 'number of pages'])),
        mrp: cleanText(ldPrice || pickField(kv, ['mrp', 'price'])),
        genre: cleanText(Array.isArray(ld?.genre) ? ld.genre.join(', ') : (ld?.genre || pickField(kv, ['genre', 'category']))),
        summary: cleanText(ld?.description || extractMeta(html, 'og:description') || hit.snippet || ''),
        thumbnail: cleanCoverUrl(rawThumb, hit.url),
        isbn: normalizeIsbn(ld?.isbn || pickField(kv, ['isbn-13', 'isbn']) || isbnMatch?.[0] || fallbackIsbn),
        language: isKn ? 'Kannada' : langRaw,
        languageCode: isKn ? 'kn' : '',
        resourceLinks: [{ label: `${sourceLabel} Listing`, url: hit.url, isFree }]
      };
    }
  }

  // Fallback to search engine snippet if target page blocked scraping
  if (!hit.title || isJunkBookPage(hit.url, hit.title, '', '')) return null;
  const isKn = /[\u0C80-\u0CFF]/.test(`${hit.title} ${hit.snippet}`) || defaultLang === 'Kannada';
  return {
    source: `${sourceLabel} (${hit.engine})`,
    title: hit.title,
    author: '',
    publisher: '',
    year: extractYear(hit.snippet),
    pages: '',
    mrp: '',
    genre: '',
    summary: hit.snippet || '',
    thumbnail: '',
    isbn: normalizeIsbn(fallbackIsbn),
    language: isKn ? 'Kannada' : defaultLang,
    languageCode: isKn ? 'kn' : '',
    resourceLinks: [{ label: `${sourceLabel} Listing`, url: hit.url, isFree }]
  };
}

export default {
  async fetch(request) {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const isbn = normalizeIsbn(searchParams.get('isbn') || '');
    const lang = (searchParams.get('lang') || 'kn').trim().toLowerCase();
    const debug = searchParams.get('debug') === '1' ? [] : null;
    const defaultLang = lang === 'kn' ? 'Kannada' : '';

    const rawTerm = isbn || q;
    if (!rawTerm) {
      return new Response(JSON.stringify(debug ? { results: [], debug } : { results: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    // 1. Kannada priority chain: Total Kannada -> SapnaOnline
    let storeSeed = null;
    if (!lang || lang === 'kn') {
      const tk = await fetchStoreBook('totalkannada', { query: q, isbn, lang: 'kn', debug });
      if (tk && hasRichBookMetadata(tk)) {
        return new Response(JSON.stringify(debug ? { results: [tk], debug } : { results: [tk] }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800'
          }
        });
      }

      const sapna = await fetchStoreBook('sapnaonline', { query: q, isbn, lang: 'kn', debug });
      if (sapna && hasRichBookMetadata(sapna)) {
        return new Response(JSON.stringify(debug ? { results: [sapna], debug } : { results: [sapna] }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800'
          }
        });
      }

      storeSeed = mergeBookRecords(tk, sapna);
    }

    // 2. Multi-engine fallback (and primary path for non-Kannada languages)
    const searchQuery = isbn
      ? `${isbn} book`
      : `${rawTerm} ${lang === 'kn' ? 'kannada book' : 'book'}`;

    const settledHits = await Promise.allSettled([
      searchSerper(searchQuery, lang),
      searchSerpApi(searchQuery, 'bing'),
      searchSerpApi(searchQuery, 'duckduckgo'),
      searchDuckDuckGo(searchQuery)
    ]);

    const byUrl = new Map();
    for (const s of settledHits) {
      if (s.status !== 'fulfilled') continue;
      for (const hit of s.value) {
        const key = hit.url.replace(/\/$/, '').toLowerCase();
        if (!byUrl.has(key)) byUrl.set(key, hit);
      }
    }

    const topHits = [...byUrl.values()]
      .sort((a, b) => domainScore(a.url) - domainScore(b.url))
      .slice(0, 6);

    const enriched = await Promise.all(
      topHits.map((hit) => enrichCandidate(hit, isbn, defaultLang))
    );
    let results = enriched.filter(Boolean);

    if (storeSeed) {
      results = results.length
        ? [mergeBookRecords(storeSeed, results[0]), ...results.slice(1)]
        : [storeSeed];
    }

    return new Response(JSON.stringify(debug ? { results, debug } : { results }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800'
      }
    });
  }
};
