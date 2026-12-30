// my-library/api/book-lookup.js
const PRIORITY_DOMAINS = [
  'sampada.net',
  'totalkannada.com',
  'sapnaonline.com',
  'goodreads.com',
  'amazon.in',
  'flipkart.com',
  'openlibrary.org',
  'archive.org',
  'wikipedia.org'
];

function normalizeIsbn(raw = '') {
  return String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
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
  const rowRe = /<tr[^>]*>[\s\S]*?<t[hd][^>]*>([\s\S]*?)<\/t[hd]>[\s\S]*?<td[^>]*>([\s\S]*?)<\/td>[\s\S]*?<\/tr>/gi;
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

async function fetchText(url, options = {}, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'kn,en-IN;q=0.9,en;q=0.8',
        ...(options.headers || {})
      }
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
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
    // Unwrap DuckDuckGo redirect URLs (?uddg=...)
    try {
      const parsed = new URL(href, 'https://html.duckduckgo.com');
      if (parsed.searchParams.get('uddg')) {
        href = decodeURIComponent(parsed.searchParams.get('uddg'));
      }
    } catch {
      // keep raw href
    }
    if (!/^https?:\/\//i.test(href)) continue;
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
      .filter((item) => item.link && /^https?:\/\//i.test(item.link))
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
      .filter((item) => item.link && /^https?:\/\//i.test(item.link))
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
      const isbnMatch = html.match(/\b(?:97[89][-\s]?)?(?:\d[-\s]?){9}[\dXx]\b/);
      const langRaw = cleanText(ld?.inLanguage || pickField(kv, ['language']) || defaultLang);
      const isKn = /kannada|\bkn\b/i.test(langRaw) || /[\u0C80-\u0CFF]/.test(title + (hit.snippet || ''));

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
        thumbnail: Array.isArray(ld?.image) ? ld.image[0] : (ld?.image || extractMeta(html, 'og:image') || ''),
        isbn: normalizeIsbn(ld?.isbn || pickField(kv, ['isbn-13', 'isbn']) || isbnMatch?.[0] || fallbackIsbn),
        language: isKn ? 'Kannada' : langRaw,
        languageCode: isKn ? 'kn' : '',
        resourceLinks: [{ label: `${sourceLabel} Listing`, url: hit.url, isFree }]
      };
    }
  }

  // Fallback to search engine snippet if target page blocked scraping
  if (!hit.title) return null;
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
    const lang = (searchParams.get('lang') || 'kn').trim();
    const defaultLang = lang === 'kn' ? 'Kannada' : '';

    const rawTerm = isbn || q;
    if (!rawTerm) {
      return new Response(JSON.stringify({ results: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
    }

    const searchQuery = isbn
      ? `${isbn} book`
      : `${rawTerm} ${lang === 'kn' ? 'kannada book' : 'book'}`;

    // Run all available engines in parallel
    const settledHits = await Promise.allSettled([
      searchSerper(searchQuery, lang),
      searchSerpApi(searchQuery, 'bing'),
      searchSerpApi(searchQuery, 'duckduckgo'),
      searchDuckDuckGo(searchQuery)
    ]);

    // Deduplicate by URL and sort priority book sites first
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
    const results = enriched.filter(Boolean);

    return new Response(JSON.stringify({ results }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800'
      }
    });
  }
};
