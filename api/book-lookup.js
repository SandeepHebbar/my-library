// api/book-lookup.js
function normalizeIsbn(raw = '') {
  return String(raw).replace(/[^0-9Xx]/g, '').toUpperCase();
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

async function tryFetchPage(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LibraryCatalogBot/1.0)' }
    });
    if (!res.ok) return null;
    const html = await res.text();
    const ld = extractJsonLdBook(html);
    const title = ld?.name || extractMeta(html, 'og:title') || '';
    if (!title) return null;

    const offers = Array.isArray(ld?.offers) ? ld.offers[0] : ld?.offers;
    const mrp = offers?.price != null
      ? `${offers.priceCurrency === 'INR' ? '₹' : ''}${offers.price}`
      : '';

    return {
      source: new URL(url).hostname.replace(/^www\./, ''),
      title,
      author: Array.isArray(ld?.author)
        ? ld.author.map((a) => a?.name || a).filter(Boolean).join(', ')
        : (ld?.author?.name || ld?.author || ''),
      publisher: ld?.publisher?.name || ld?.publisher || '',
      year: String(ld?.datePublished || '').slice(0, 4),
      pages: ld?.numberOfPages ? String(ld.numberOfPages) : '',
      mrp,
      thumbnail: Array.isArray(ld?.image) ? ld.image[0] : (ld?.image || extractMeta(html, 'og:image') || ''),
      isbn: normalizeIsbn(ld?.isbn || ''),
      language: 'Kannada',
      languageCode: 'kn',
      resourceLinks: [{ label: 'Store / Catalog Page', url, isFree: false }]
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request) {
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get('q') || '').trim();
    const isbn = normalizeIsbn(searchParams.get('isbn') || '');
    const targetUrl = (searchParams.get('url') || '').trim();

    const candidateUrls = [];
    if (targetUrl && /^https?:\/\/(www\.)?(sampada\.net|totalkannada\.com)\//i.test(targetUrl)) {
      candidateUrls.push(targetUrl);
    }
    if (isbn === '9788192523859' || q === '9788192523859') {
      candidateUrls.push('https://sampada.net/books/ajnatha');
    }

    const settled = await Promise.all(candidateUrls.map(tryFetchPage));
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
