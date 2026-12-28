const MAX_IMAGE_BYTES = 5_000_000;
const STATIC_ASSETS = __CURA_STATIC_ASSETS__;
__CURA_SHARE_SERVICE__
const PAGE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; CuraShoppingCanvas/1.0; +https://cura.app)',
  'Accept-Language': 'en-CA,en-US;q=0.9,en;q=0.8',
};

function publicUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host || /^[\d.:]+$/.test(host) || host.includes(':') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')
    || /^(?:0|10|127|169\.254|192\.168|172\.(?:1[6-9]|2\d|3[01]))\./.test(host)
    || /^0x[\da-f]+$/i.test(host) || /^\d+$/.test(host)) return null;
  return url;
}

async function fetchPublic(raw, init = {}, maxRedirects = 4) {
  let url = publicUrl(raw);
  if (!url) throw new Error('INVALID_URL');
  for (let i = 0; i <= maxRedirects; i += 1) {
    const response = await fetch(url, { ...init, redirect: 'manual' });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get('location');
    if (!location || i === maxRedirects) throw new Error('REDIRECT_LIMIT');
    url = publicUrl(new URL(location, url).href);
    if (!url) throw new Error('INVALID_REDIRECT');
  }
  throw new Error('REDIRECT_LIMIT');
}

const htmlDecode = (value = '') => value
  .replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
  .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&nbsp;/gi, ' ')
  .replace(/&#(x[\da-f]+|\d+);/gi, (_m, code) => {
    const n = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : parseInt(code, 10);
    return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : _m;
  });

function meta(html, key) {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const name = tag.match(/\b(?:property|name|itemprop)\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase();
    if (name !== key.toLowerCase()) continue;
    const value = tag.match(/\bcontent\s*=\s*(["'])(.*?)\1/i)?.[2];
    if (value) return htmlDecode(value);
  }
  return '';
}

const plain = (value) => typeof value === 'string' ? value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  : typeof value === 'number' ? String(value) : '';
const list = (value) => Array.isArray(value) ? value : value ? [value] : [];
const flatten = (value) => Array.isArray(value) ? value.flatMap(flatten)
  : value && typeof value === 'object' ? [value, ...Object.values(value).flatMap(flatten)] : [];
const safeImageUrl = (value, base) => {
  const raw = typeof value === 'string' ? value : value?.url ?? value?.contentUrl ?? value?.image ?? '';
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try { const url = new URL(raw, base); return publicUrl(url.href)?.href ?? ''; } catch { return ''; }
};

async function scrapeWithFirecrawl(pageUrl, apiKey) {
  if (!apiKey) return { status: 'not_configured' };
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Exact product title shown on this product page; empty if unavailable.' },
      brand: { type: 'string', description: 'Brand printed for the product; empty if unavailable.' },
      imageUrl: { type: 'string', description: 'Absolute URL of the primary product listing image, not a logo, icon, banner, or recommendation; empty if unavailable.' },
      price: { type: 'string', description: 'Current displayed product price as a decimal number, excluding currency symbols; empty if unavailable.' },
      currency: { type: 'string', description: 'Three-letter ISO currency code for the current displayed price; empty if unavailable.' },
    },
    required: ['title', 'brand', 'imageUrl', 'price', 'currency'],
    additionalProperties: false,
  };
  try {
    const response = await fetch('https://api.firecrawl.dev/v2/scrape', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: pageUrl,
        onlyMainContent: false,
        waitFor: 1500,
        formats: [{
          type: 'json',
          prompt: 'Extract only product information that is explicitly visible on this exact listing page. Return the selected/current sale price, not a crossed-out previous price, price range, shipping cost, or a price from a recommendation. Do not guess. Use empty strings for unavailable fields. imageUrl must be the primary image for this product listing.',
          schema,
        }],
      }),
      signal: AbortSignal.timeout(35_000),
    });
    if (!response.ok) return { status: response.status === 401 || response.status === 403 ? 'authorization_failed' : response.status === 429 ? 'rate_limited' : 'unavailable' };
    const result = await response.json();
    const data = result?.data ?? result;
    let fields = data?.json ?? data?.extract ?? null;
    if (typeof fields === 'string') { try { fields = JSON.parse(fields); } catch { fields = null; } }
    if (!fields || typeof fields !== 'object') fields = {};
    const title = usableTitle(plain(fields.title));
    const brand = plain(fields.brand);
    const imageUrl = safeImageUrl(fields.imageUrl, pageUrl);
    const rawPrice = plain(fields.price);
    const price = /^\d+(?:\.\d{1,2})?$/.test(rawPrice) ? rawPrice : '';
    const currency = plain(fields.currency).toUpperCase().match(/^[A-Z]{3}$/)?.[0] ?? '';
    return {
      status: 'ok', title, brand, imageUrl, imageUrls: imageUrl ? [imageUrl] : [], price: currency ? price : '', currency: price ? currency : '',
      imageFallbackTried: false,
      fieldSources: {
        ...(title ? { title: 'firecrawl_json' } : {}),
        ...(brand ? { brand: 'firecrawl_json' } : {}),
        ...(imageUrl ? { imageUrl: 'firecrawl_json' } : {}),
        ...(price ? { price: 'firecrawl_json' } : {}),
        ...(currency ? { currency: 'firecrawl_json' } : {}),
      },
      fieldConfidence: { ...(title ? { title: 'HIGH' } : {}) },
    };
  } catch { return { status: 'unavailable' }; }
}

function usableTitle(title) {
  return /^(?:access denied|forbidden|just a moment|attention required|captcha|verify (?:you|your)|robot check|request blocked|page not found|error|loading)(?:\b|$)/i.test(title) ? '' : title;
}

function parsePage(html, pageUrl) {
  const products = [];
  for (const match of html.matchAll(/<script\b[^>]*type\s*=\s*(["'])application\/ld\+json\1[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { products.push(...flatten(JSON.parse(htmlDecode(match[2].trim())))); } catch { /* malformed or dynamic JSON-LD */ }
  }
  const product = products.find((entry) => list(entry['@type']).some((type) => /product/i.test(String(type)))) ?? {};
  const name = usableTitle(plain(product.name) || meta(html, 'og:title') || meta(html, 'twitter:title')
    || plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]) || plain(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]));
  const brand = plain(product.brand?.name ?? product.brand) || meta(html, 'product:brand') || meta(html, 'og:site_name');
  const images = [...new Set([
    ...list(product.image).map((image) => safeImageUrl(image, pageUrl)),
    safeImageUrl(meta(html, 'og:image'), pageUrl),
    safeImageUrl(meta(html, 'twitter:image'), pageUrl),
  ].filter(Boolean))];
  const offer = list(product.offers).find((item) => item && item.price != null) ?? {};
  const priceText = plain(offer.price ?? (meta(html, 'product:price:amount') || meta(html, 'og:price:amount')));
  const price = (priceText.match(/[0-9][0-9,.]*/)?.[0] ?? '').replace(/,/g, '');
  const currency = (plain(offer.priceCurrency) || meta(html, 'product:price:currency')).toUpperCase();
  return {
    title: name,
    brand,
    retailer: retailerOf(new URL(pageUrl)),
    imageUrl: images[0] ?? '',
    imageUrls: images.slice(0, 12),
    price,
    currency,
    availability: plain(offer.availability),
    availabilityVerified: Boolean(offer.availability),
    colors: [], sizes: [],
    fieldSources: { ...(name ? { title: 'retailer_structured_data' } : {}), ...(brand ? { brand: 'retailer_structured_data' } : {}), ...(images.length ? { imageUrl: 'retailer_metadata' } : {}), ...(price ? { price: 'retailer_structured_data' } : {}), ...(currency ? { currency: 'retailer_structured_data' } : {}) },
    fieldConfidence: { ...(name ? { title: 'HIGH' } : {}) },
    imageFallbackTried: false,
  };
}

function retailerOf(url) {
  const labels = url.hostname.replace(/^(?:www\d*|shop|store|m|mobile)\./i, '').split('.');
  const label = labels.length >= 3 && labels.at(-1).length === 2 && /^(?:co|com|net|org)$/.test(labels.at(-2)) ? labels.at(-3) : labels.at(-2) || labels[0];
  return label === 'hm' ? 'H&M' : label;
}

async function extractProduct(request, env) {
  const payload = await request.json().catch(() => ({}));
  const pageUrl = publicUrl(payload.url);
  if (!pageUrl) return Response.json({ error: 'This product link could not be used.' }, { status: 400 });
  const empty = { title: '', brand: '', retailer: retailerOf(pageUrl), imageUrl: '', imageUrls: [], price: '', currency: '', colors: [], sizes: [], fieldSources: {}, fieldConfidence: {}, imageFallbackTried: false };
  let direct = empty;
  // Firecrawl is the primary resolver when configured; direct metadata remains a safe fallback.
  const scrapePromise = scrapeWithFirecrawl(pageUrl.href, env.FIRECRAWL_API_KEY);
  try {
    const response = await fetchPublic(pageUrl.href, { headers: { ...PAGE_HEADERS, Accept: 'text/html,application/xhtml+xml' }, signal: AbortSignal.timeout(9_000) });
    if (response.ok && /text\/html|application\/xhtml\+xml/i.test(response.headers.get('content-type') ?? '')) {
      const html = new TextDecoder().decode((await readUpTo(response, 3_000_000)).bytes);
      direct = { ...empty, ...parsePage(html, pageUrl.href) };
    }
  } catch { /* blocked retailer */ }
  const scraped = await scrapePromise;
  const rejected = new Set(Array.isArray(payload.rejectedImages) ? payload.rejectedImages : []);
  const images = [...new Set([scraped.imageUrl, ...(direct.imageUrls || []), safeImageUrl(payload.existing?.imageUrl,pageUrl.href)].filter(url => url && !rejected.has(url)))];
  const useScrapedPrice = Boolean(scraped.price && scraped.currency);
  const useDirectPrice = Boolean(direct.price && direct.currency);
  const chosenPrice = useScrapedPrice ? scraped : useDirectPrice ? direct : empty;
  const product = {
    ...direct,
    title: scraped.title || direct.title || '',
    brand: scraped.brand || direct.brand,
    imageUrl: images[0] || '',
    imageUrls: images.slice(0, 12),
    price: chosenPrice.price, currency: chosenPrice.currency,
    fieldSources: { ...direct.fieldSources, ...scraped.fieldSources },
    fieldConfidence: { ...direct.fieldConfidence, ...scraped.fieldConfidence },
    importStatus: scraped.status === 'ok' ? (scraped.title && scraped.price && scraped.imageUrl ? 'complete' : 'partial') : scraped.status,
  };
  if (product.price) { product.fieldSources.price = chosenPrice.fieldSources?.price; product.fieldSources.currency = chosenPrice.fieldSources?.currency; }
  else { delete product.fieldSources.price; delete product.fieldSources.currency; }
  if (!product.imageUrl) delete product.fieldSources.imageUrl;
  else if (product.imageUrl !== scraped.imageUrl) product.fieldSources.imageUrl = direct.imageUrls.includes(product.imageUrl) ? 'retailer_metadata' : 'existing_image';
  if (!product.title) { delete product.fieldSources.title; delete product.fieldConfidence.title; }
  // Never turn an opaque product ID, bot challenge or a guessed price into a verified product.
  product.resolutionStatus = product.title && product.imageUrl && product.price ? 'RESOLVED' : product.title || product.imageUrl || product.price ? 'PARTIAL' : 'UNRESOLVED';
  return Response.json(product, { headers: { 'Cache-Control': 'no-store' } });
}

// Read a response without ever holding more than `limit` bytes of it.
async function readUpTo(response, limit) {
  if (!response.body) return { bytes: new Uint8Array(0), truncated: false };
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.byteLength > limit) {
      chunks.push(value.subarray(0, limit - size));
      size = limit;
      truncated = true;
      await reader.cancel().catch(() => {});
      break;
    }
    chunks.push(value);
    size += value.byteLength;
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return { bytes, truncated };
}

// Decide the type from the file's own first bytes, not from what the other server claims.
// SVG is deliberately absent: it can carry script.
function imageTypeOf(bytes) {
  const text = (from, to) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0x89 && text(1, 4) === 'PNG') return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a') return 'image/gif';
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return 'image/webp';
  if (text(4, 8) === 'ftyp') {
    const boxEnd = Math.min(bytes.length, ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0, 64);
    for (let at = 8; at + 4 <= boxEnd; at += 4) if (['avif', 'avis'].includes(text(at, at + 4))) return 'image/avif';
  }
  return '';
}

async function proxyImage(request) {
  const raw = new URL(request.url).searchParams.get('url') ?? '';
  if (!publicUrl(raw)) return Response.json({ error: 'Please provide a public product-image URL.' }, { status: 400 });
  try {
    const response = await fetchPublic(raw, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CuraImageProxy/1.0)' }, signal: AbortSignal.timeout(12_000) });
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (!response.ok || !/^image\//i.test(response.headers.get('content-type') ?? '') || declared > MAX_IMAGE_BYTES) throw new Error('IMAGE_FETCH_FAILED');
    const { bytes, truncated } = await readUpTo(response, MAX_IMAGE_BYTES);
    if (truncated) throw new Error('IMAGE_TOO_LARGE');
    const contentType = imageTypeOf(bytes);
    if (!contentType) throw new Error('UNSUPPORTED_IMAGE');
    return new Response(bytes, { headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cross-Origin-Resource-Policy': 'same-origin',
    } });
  } catch {
    return Response.json({ error: 'That retailer image could not be retrieved.' }, { status: 422 });
  }
}

// Keep this date-stamped estimate available on the hosted Worker, not only Express.
let exchangeRateCache = null;
let exchangeRateCacheExpiresAt = 0;
async function exchangeRates() {
  if (exchangeRateCache && Date.now() < exchangeRateCacheExpiresAt) return Response.json(exchangeRateCache);
  try {
    const response = await fetch('https://open.er-api.com/v6/latest/USD', {signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw new Error('Rates provider unavailable');
    const data = await response.json();
    if (data?.result !== 'success' || data?.rates?.USD !== 1) throw new Error('Invalid rates');
    const rates = Object.fromEntries(Object.entries(data.rates).filter(([code, value]) => /^[A-Z]{3}$/.test(code) && typeof value === 'number' && Number.isFinite(value) && value > 0));
    exchangeRateCache = {base:'USD', rates, updatedAt:data.time_last_update_utc ?? new Date().toISOString()};
    exchangeRateCacheExpiresAt = Date.now() + 12 * 60 * 60 * 1000;
    return Response.json(exchangeRateCache);
  } catch {
    if (exchangeRateCache) return Response.json(exchangeRateCache);
    return Response.json({ error: 'Exchange-rate estimate unavailable' }, {status:503});
  }
}

// Sent with every page and script. Only this site's own code may run.
const PAGE_SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self' https://chatgpt.com https://*.chatgpt.com",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Content-Type-Options': 'nosniff',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/shares' || url.pathname.startsWith('/api/shares/')) return handlePublicShare(request,env.BUCKET);
    if (url.pathname === '/api/exchange-rates' && request.method === 'GET') return exchangeRates();
    if (url.pathname === '/api/extract-product' && request.method === 'POST') return extractProduct(request, env);
    if (url.pathname === '/api/image-proxy' && request.method === 'GET') return proxyImage(request);
    if (url.pathname.startsWith('/api/')) return Response.json({ error: 'API route not found.' }, { status: 404 });
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const asset = STATIC_ASSETS[url.pathname];
    if (asset) {
      const body = asset.encoding === 'base64'
        ? Uint8Array.from(atob(asset.body), (character) => character.charCodeAt(0))
        : asset.body;
      return new Response(request.method === 'HEAD' ? null : body, { headers: { 'Content-Type': asset.contentType, 'Cache-Control': asset.cacheControl ?? 'public, max-age=31536000, immutable', ...PAGE_SECURITY_HEADERS } });
    }
    const body = STATIC_ASSETS['/index.html'];
    if (!body) return new Response('Cura app shell is missing.', { status: 503 });
    return new Response(request.method === 'HEAD' ? null : body.body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...PAGE_SECURITY_HEADERS } });
  },
};
