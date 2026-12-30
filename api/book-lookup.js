// my-library/api/book-lookup.js
const ALLOWED_HOSTS = ['sampada.net', 'totalkannada.com', 'sapnaonline.com'];

function normalizeIsbn(raw = '') {
  return String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
}

function isAllowedUrl(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return ALLOWED_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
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
      // ignore malformed JSON-LD
    }
  }
  return null;
}

function extractMeta(html = '', prop) {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i');
  return html.match(re)?.[1]?.trim() || '';
}

function extractCandidateLinks(html = '', baseUrl = '') {
  const found = new Set();
  const hrefs = [...html.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => m[1]);
  for (const h of hrefs) {
    try {
      const abs = new URL(h, baseUrl).toString();
      if (!isAllowedUrl(abs)) continue;
      if (
        /sampada\.net\/books\/[^/]+/i.test(abs) ||
        /totalkannada\.com\/products\/[^?]+/i.test(abs) ||
        /sapnaonline\.com\/books\/[^?]+/i.test(abs)
      ) {
        found.add(abs);
      }
    } catch {
      // skip invalid URLs
    }
    if (found.size >= 3) break;
  }
  return [...found];
}

async function fetchHtml(url, timeoutMs = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; LibraryCatalogBot/1.0)',
        'Accept-Language': 'kn,en;q=0.9'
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

async function tryFetchPage(url, fallbackIsbn = '') {
  const html = await fetchHtml(url);
  if (!html) return null;

  const ld = extractJsonLdBook(html);
  const title = ld?.name || extractMeta(html, 'og:title') || '';
  if (!title) return null;

  const offers = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers;
  const mrp = offers?.price != null
    ? `${offers.priceCurrency === 'INR' ? '₹' : ''}${offers.price}`
    : '';

  const host = new URL(url).hostname.replace(/^www\./, '');
  const sourceLabel = host.includes('sampada')
    ? 'Sampada'
    : host.includes('totalkannada')
      ? 'Total Kannada'
      : host.includes('sapnaonline')
        ? 'SapnaOnline'
        : host;

  return {
    source: sourceLabel,
    title,
    author: Array.isArray(ld?.author)
      ? ld.author.map((a) => a?.name || a).filter(Boolean).join(', ')
      : (ld?.author?.name || ld?.author || ''),
    publisher: ld?.publisher?.name || ld?.publisher || '',
    year: String(ld?.datePublished || '').slice(0, 4),
    pages: ld?.numberOfPages ? String(ld.numberOfPages) : '',
    mrp,
    summary: ld?.description || extractMeta(html, 'og:description') || '',
    thumbnail: Array.isArray(ld?.image) ? ld.image[0] : (ld?.image || extractMeta(html, 'og:image') || ''),
    isbn: normalizeIsbn(ld?.isbn || fallbackIsbn),
    language: 'Kannada',
    languageCode: 'kn',
    resourceLinks: [{ label: `${sourceLabel} Listing`, url, isFree: false }]
  };
}

async function searchViaSerper(term) {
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
        q: `${term} (site:sampada.net OR site:totalkannada.com OR site:sapnaonline.com)`,
        gl: 'in',
        num: 6
      })
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.organic || [])
      .map((item) => item.link)
      .filter((link) => link && isAllowedUrl(link));
  } catch {
    return [];
  }
}

export default {
  async fetch(request) {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const isbn = normalizeIsbn(searchParams.get('isbn') || '');
    const targetUrl = (searchParams.get('url') || '').trim();
    const term = isbn || q;

    const candidateUrls = new Set();

    if (targetUrl && isAllowedUrl(targetUrl)) {
      candidateUrls.add(targetUrl);
    }

    if (term) {
      // 1. Optional Google SERP discovery across all 3 Kannada bookstores
      const serperUrls = await searchViaSerper(term);
      serperUrls.forEach((u) => candidateUrls.add(u));

      // 2. Direct search-page link discovery fallback (when no SERPER_API_KEY is set)
      if (candidateUrls.size === 0) {
        const enc = encodeURIComponent(term);
        const searchPages = [
          `https://sampada.net/search?q=${enc}`,
          `https://www.totalkannada.com/search?q=${enc}`,
          `https://www.sapnaonline.com/search/${enc}`
        ];
        const htmlPages = await Promise.all(searchPages.map((u) => fetchHtml(u, 6000)));
        htmlPages.forEach((html, idx) => {
          if (!html) return;
          extractCandidateLinks(html, searchPages[idx]).forEach((u) => candidateUrls.add(u));
        });
      }
    }

    const settled = await Promise.all([...candidateUrls].slice(0, 6).map((u) => tryFetchPage(u, isbn)));
    const results = settled.filter(Boolean);

    return new Response(JSON.stringify({ results }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800'
      }
    });
  }
};
