import type { Metadata } from 'next';
import { headers } from 'next/headers';

interface ProductMetaPayload {
  _id?: string;
  name?: string;
  description?: string;
  categoryName?: string;
  subcategory?: string;
  finalPrice?: number;
  originalPrice?: number;
  images?: Array<string | { url?: string }>;
}

const DEFAULT_SITE_NAME = 'Plants in Garden';
const DEFAULT_DESCRIPTION = 'Fresh plants, seeds & garden supplies delivered to your doorstep.';

function extractFirstImageUrl(images?: ProductMetaPayload['images']): string {
  if (!Array.isArray(images) || images.length === 0) return '';
  for (const img of images) {
    const url = typeof img === 'string' ? img.trim() : String(img?.url || '').trim();
    if (/^https:\/\//i.test(url)) return url;
  }
  return '';
}

function cleanDescription(text?: string, fallback?: string): string {
  const raw = String(text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = raw || fallback || DEFAULT_DESCRIPTION;
  return base.length > 160 ? `${base.slice(0, 157).trimEnd()}...` : base;
}

function getCandidateApiBases(host: string, proto: string): string[] {
  const candidates = [
    process.env.INTERNAL_API_URL,
    process.env.NEXT_PUBLIC_API_URL,
    host ? `${proto}://${host}` : undefined,
    'http://127.0.0.1:5051',
    'http://127.0.0.1:5050',
  ];

  const unique: string[] = [];
  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.replace(/\/api(?:\/.*)?$/, '').replace(/\/+$/, '');
    if (cleaned && !unique.includes(cleaned)) {
      unique.push(cleaned);
    }
  }
  return unique;
}

function normalizeStoreHeader(host: string): string {
  const bare = host.split(':')[0].toLowerCase();
  const parts = bare.split('.').filter(Boolean);
  const sub = parts[0] === 'www' && parts.length > 1 ? parts[1] : parts[0] || '';
  if (!sub || sub === 'localhost' || sub === '127' || sub.includes('plantingarden') || sub.includes('plantsingarden')) {
    return 'plantsingarden';
  }
  return sub;
}

async function fetchProductForMetadata(
  id: string,
  host: string,
  proto: string
): Promise<ProductMetaPayload | null> {
  const bases = getCandidateApiBases(host, proto);
  const storeHeader = normalizeStoreHeader(host);

  for (const base of bases) {
    try {
      const res = await fetch(`${base}/api/products/${encodeURIComponent(id)}`, {
        headers: {
          Accept: 'application/json',
          'X-Store-Name': storeHeader,
        },
        next: { revalidate: 60 },
        signal: AbortSignal.timeout(4000),
      });

      if (res.status === 404) {
        return null;
      }
      if (!res.ok) continue;

      const payload = (await res.json()) as { success?: boolean; data?: ProductMetaPayload };
      if (payload?.success && payload?.data) {
        return payload.data;
      }
    } catch {
      // Try next candidate backend URL
    }
  }

  return null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const headerStore = await headers();
  const rawHost =
    headerStore.get('x-forwarded-host') ||
    headerStore.get('host') ||
    'www.plantingarden.com';
  const host = rawHost.split(',')[0].trim();
  const rawProto = headerStore.get('x-forwarded-proto')?.split(',')[0].trim();
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host);
  const proto = rawProto || (isLocal ? 'http' : 'https');
  const siteOrigin = isLocal ? `${proto}://${host}` : `https://${host}`;

  const product = await fetchProductForMetadata(id, host, proto);

  if (!product || !product.name) {
    return {
      title: `Product not found | ${DEFAULT_SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      openGraph: {
        title: `Product not found | ${DEFAULT_SITE_NAME}`,
        description: DEFAULT_DESCRIPTION,
        url: `${siteOrigin}/product/${encodeURIComponent(id)}`,
        siteName: DEFAULT_SITE_NAME,
        type: 'website',
      },
    };
  }

  const price = Number(product.finalPrice ?? product.originalPrice ?? 0);
  const priceLabel = price > 0 ? `₹${price.toLocaleString('en-IN')}` : '';
  const title = priceLabel
    ? `${product.name} (${priceLabel}) | ${DEFAULT_SITE_NAME}`
    : `${product.name} | ${DEFAULT_SITE_NAME}`;
  const fallbackDesc = priceLabel
    ? `Buy ${product.name} online for ${priceLabel}. ${DEFAULT_DESCRIPTION}`
    : `Buy ${product.name} online. ${DEFAULT_DESCRIPTION}`;
  const description = cleanDescription(product.description, fallbackDesc);
  const canonicalUrl = `${siteOrigin}/product/${encodeURIComponent(product._id || id)}`;

  const rawImageUrl = extractFirstImageUrl(product.images);
  const isWebpOrAvif = /\.(webp|avif)(?:$|\?)/i.test(rawImageUrl);
  const isPng = /\.png(?:$|\?)/i.test(rawImageUrl);

  // WhatsApp/Meta crawlers sometimes drop WebP thumbnails; serve a JPEG OG image via backend endpoint when needed
  const ogImageUrl = rawImageUrl
    ? isWebpOrAvif && !isLocal
      ? `${siteOrigin}/api/products/${encodeURIComponent(product._id || id)}/og-image`
      : rawImageUrl
    : '';

  const ogImageEntry = ogImageUrl
    ? isWebpOrAvif && !isLocal
      ? {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          width: 1200,
          height: 630,
          type: 'image/jpeg',
          alt: product.name,
        }
      : {
          url: ogImageUrl,
          secureUrl: ogImageUrl,
          type: isPng ? 'image/png' : 'image/jpeg',
          alt: product.name,
        }
    : null;

  const other: Record<string, string> = {};
  if (price > 0) {
    other['product:price:amount'] = String(price);
    other['product:price:currency'] = 'INR';
  }

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: product.name,
      description,
      url: canonicalUrl,
      siteName: DEFAULT_SITE_NAME,
      type: 'website',
      images: ogImageEntry ? [ogImageEntry] : [],
    },
    twitter: {
      card: 'summary_large_image',
      title: product.name,
      description,
      images: ogImageUrl ? [ogImageUrl] : [],
    },
    other,
  };
}

export default function ProductDetailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
