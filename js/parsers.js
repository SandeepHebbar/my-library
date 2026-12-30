/* =========================================================
   parsers.js — Backend-free FastAPI-style HTML/JSON-LD Parser
   Targets: sampada.net, totalkannada.com (plus generic fallback)
   ========================================================= */

/**
 * Mirrors a FastAPI Pydantic response model (shape documentation + normalizer).
 * @typedef {Object} BookMetadataResponse
 * @property {string} source
 * @property {string} url
 * @property {string} title
 * @property {string} author
 * @property {string} language
 * @property {string} languageCode
 * @property {string} genre
 * @property {string} summary
 * @property {string} pages
 * @property {string} year
 * @property {string} publisher
 * @property {string} mrp
 * @property {string} thumbnail
 * @property {string} isbn
 * @property {Array<{label: string, url: string, isFree: boolean}>} resourceLinks
 */

function cleanText(v) {
  return String(v ?? '').replace(/\s+/g, ' ').trim();
}

function normalizeIsbn(raw) {
  return String(raw ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();
}

function extractYear(raw) {
  const m = String(raw ?? '').match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return m ? m[1] : '';
}

function toHttps(url, baseUrl = '') {
  if (!url) return '';
  try {
    const resolved = new URL(url, baseUrl || undefined);
    if (resolved.protocol === 'http:') resolved.protocol = 'https:';
    return resolved.toString();
  } catch {
    return String(url).replace(/^http:\/\//i, 'https://');
  }
}

function extractJsonLdBlocks(doc) {
  const blocks = [];
  const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
  for (const s of scripts) {
    const raw = (s.textContent || '').trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw);
      const queue = Array.isArray(parsed) ? parsed : [parsed];
      while (queue.length) {
        const node = queue.shift();
        if (!node || typeof node !== 'object') continue;
        if (Array.isArray(node['@graph'])) queue.push(...node['@graph']);
        blocks.push(node);
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return blocks;
}

function pickProductOrBookJsonLd(blocks) {
  const types = new Set(['Book', 'Product', 'CreativeWork']);
  for (const b of blocks) {
    const t = b['@type'];
    const list = Array.isArray(t) ? t : [t];
    if (list.some((x) => types.has(String(x)))) return b;
  }
  return null;
}

function extractLabeledTableOrDtValues(doc) {
  const map = new Map();

  // Table rows: <td>Label</td><td>Value</td> or <th>Label</th><td>Value</td>
  for (const tr of doc.querySelectorAll('table tr')) {
    const cells = tr.querySelectorAll('th, td');
    if (cells.length >= 2) {
      const k = cleanText(cells[0].textContent).toLowerCase();
      const v = cleanText(cells[1].textContent);
      if (k && v && !map.has(k)) map.set(k, v);
    }
  }

  // Definition lists: <dt>Label</dt><dd>Value</dd>
  for (const dt of doc.querySelectorAll('dt')) {
    const dd = dt.nextElementSibling;
    if (dd && dd.tagName === 'DD') {
      const k = cleanText(dt.textContent).toLowerCase();
      const v = cleanText(dd.textContent);
      if (k && v && !map.has(k)) map.set(k, v);
    }
  }

  return map;
}

function findByKeys(map, keys) {
  for (const k of keys) {
    for (const [mk, mv] of map.entries()) {
      if (mk.includes(k)) return mv;
    }
  }
  return '';
}

function parseHtmlWithAdapter(html, url = '', sourceName = 'Web') {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = extractJsonLdBlocks(doc);
  const ld = pickProductOrBookJsonLd(blocks);
  const kv = extractLabeledTableOrDtValues(doc);

  const ogTitle = doc.querySelector('meta[property="og:title"]')?.content || '';
  const ogDesc = doc.querySelector('meta[property="og:description"]')?.content || '';
  const ogImage = doc.querySelector('meta[property="og:image"]')?.content || '';
  const h1 = doc.querySelector('h1')?.textContent || '';

  const ldAuthor = Array.isArray(ld?.author)
    ? ld.author.map((a) => (typeof a === 'string' ? a : a?.name)).filter(Boolean).join(', ')
    : (typeof ld?.author === 'string' ? ld.author : ld?.author?.name || '');

  const offers = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers;
  const ldPrice = offers?.price != null
    ? `${offers.priceCurrency === 'INR' ? '₹' : `${offers.priceCurrency || ''} `}${offers.price}`.trim()
    : '';

  const bodyText = doc.body?.innerText || '';
  const isbnMatch = bodyText.match(/\b(?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx]\b/);

  const title = cleanText(ld?.name || ogTitle || h1 || doc.title || '');
  const author = cleanText(ldAuthor || findByKeys(kv, ['author', 'writer', 'creator']));
  const publisher = cleanText(
    (typeof ld?.publisher === 'string' ? ld.publisher : ld?.publisher?.name)
    || findByKeys(kv, ['publisher', 'prakashana', 'imprint'])
  );
  const pages = cleanText(ld?.numberOfPages || findByKeys(kv, ['pages', 'number of pages']));
  const year = extractYear(ld?.datePublished || findByKeys(kv, ['publication year', 'year', 'published']));
  const mrp = cleanText(ldPrice || findByKeys(kv, ['mrp', 'price']));
  const isbn = normalizeIsbn(ld?.isbn || findByKeys(kv, ['isbn-13', 'isbn']) || isbnMatch?.[0] || '');
  const summary = cleanText(ld?.description || ogDesc || '');
  const thumbRaw = Array.isArray(ld?.image) ? ld.image[0] : (ld?.image || ogImage || '');
  const thumbnail = toHttps(thumbRaw, url);

  const langRaw = cleanText(ld?.inLanguage || findByKeys(kv, ['language']) || 'Kannada');
  const isKannada = /kannada|kn/i.test(langRaw) || /[\u0C80-\u0CFF]/.test(title + summary);

  return {
    source: sourceName,
    url: toHttps(url),
    title,
    author,
    language: isKannada ? 'Kannada' : langRaw,
    languageCode: isKannada ? 'kn' : '',
    genre: cleanText(Array.isArray(ld?.genre) ? ld.genre.join(', ') : (ld?.genre || findByKeys(kv, ['genre', 'category']))),
    summary,
    pages,
    year,
    publisher,
    mrp,
    thumbnail,
    isbn,
    resourceLinks: url ? [{ label: `${sourceName} Listing`, url: toHttps(url), isFree: false }] : []
  };
}

/* ---------- FastAPI-style Router ---------- */
export class BookParserRouter {
  constructor() {
    this.routes = [];
  }

  /** @param {string} hostSuffix @param {(html: string, url: string) => BookMetadataResponse} handler */
  addRoute(hostSuffix, handler) {
    this.routes.push({ hostSuffix: hostSuffix.toLowerCase(), handler });
  }

  resolve(url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      return this.routes.find((r) => host === r.hostSuffix || host.endsWith(`.${r.hostSuffix}`)) || null;
    } catch {
      return null;
    }
  }

  /** Parse already-fetched HTML string (works offline / with browser extensions / WebViews). */
  parseHtml(html, url = '') {
    const matched = this.resolve(url);
    if (matched) return matched.handler(html, url);
    return parseHtmlWithAdapter(html, url, 'Web');
  }

  /** FastAPI-style async endpoint: GET /parse?url=... */
  async getParse(url, { timeoutMs = 8500 } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      if (!res.ok) {
        return { ok: false, status: res.status, error: `HTTP ${res.status}`, data: null };
      }
      const html = await res.text();
      return { ok: true, status: res.status, error: null, data: this.parseHtml(html, url) };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        error: err?.name === 'AbortError' ? 'Request timed out' : 'CORS or network blocked direct fetch',
        data: null
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export const parserRouter = new BookParserRouter();

parserRouter.addRoute('sampada.net', (html, url) =>
  parseHtmlWithAdapter(html, url, 'Sampada')
);

parserRouter.addRoute('totalkannada.com', (html, url) =>
  parseHtmlWithAdapter(html, url, 'Total Kannada')
);
