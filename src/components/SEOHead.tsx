import { useEffect } from 'react';

interface SEOProps {
  title: string;
  description: string;
  path?: string;
  canonicalUrl?: string;
  type?: 'website' | 'article';
  image?: string | null;
  noindex?: boolean;
  publishedTime?: string | null;
  modifiedTime?: string | null;
  authorName?: string;
  section?: string;
  tags?: string[];
  jsonLd?: Record<string, any> | Array<Record<string, any>>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string | null | undefined) {
  const selector = `meta[${attr}="${key}"]`;
  const existing = document.head.querySelector(selector);
  if (!content) {
    if (existing && existing.getAttribute('data-avio-dynamic') === 'true') {
      existing.remove();
    }
    return;
  }
  if (existing) {
    existing.setAttribute('content', content);
  } else {
    const meta = document.createElement('meta');
    meta.setAttribute(attr, key);
    meta.setAttribute('content', content);
    meta.setAttribute('data-avio-dynamic', 'true');
    document.head.appendChild(meta);
  }
}

function toAbsoluteUrl(urlOrPath: string, origin: string): string {
  if (!urlOrPath) return origin;
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  const cleanPath = urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
  return `${origin}${cleanPath}`;
}

export function SEOHead({
  title,
  description,
  path = '/',
  canonicalUrl,
  type = 'website',
  image,
  noindex = false,
  publishedTime,
  modifiedTime,
  authorName,
  section,
  tags,
  jsonLd,
}: SEOProps) {
  useEffect(() => {
    const origin = window.location.origin;
    const fullTitle = title.includes('AVIO CLOUD') ? title : `${title} | AVIO CLOUD`;
    const rawCanonical = canonicalUrl
      ? toAbsoluteUrl(canonicalUrl, origin)
      : `${origin}${path.startsWith('/') ? path : `/${path}`}`;
    const resolvedCanonical =
      rawCanonical.length > origin.length + 1 ? rawCanonical.replace(/\/+$/, '') : rawCanonical;
    const resolvedImage = image ? toAbsoluteUrl(image, origin) : null;

    document.title = fullTitle;

    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');

    upsertMeta('property', 'og:type', type);
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', resolvedCanonical);
    upsertMeta('property', 'og:image', resolvedImage);

    upsertMeta('name', 'twitter:card', resolvedImage ? 'summary_large_image' : 'summary');
    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', resolvedImage);

    if (type === 'article') {
      upsertMeta('property', 'article:published_time', publishedTime || null);
      upsertMeta('property', 'article:modified_time', modifiedTime || publishedTime || null);
      upsertMeta('property', 'article:section', section || null);
      upsertMeta('property', 'article:author', authorName || null);
      upsertMeta('name', 'keywords', tags && tags.length > 0 ? tags.join(', ') : null);
    } else {
      upsertMeta('property', 'article:published_time', null);
      upsertMeta('property', 'article:modified_time', null);
      upsertMeta('property', 'article:section', null);
      upsertMeta('property', 'article:author', null);
      upsertMeta('name', 'keywords', null);
    }

    let canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) {
      canonical.setAttribute('href', resolvedCanonical);
    } else {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      canonical.setAttribute('href', resolvedCanonical);
      document.head.appendChild(canonical);
    }

    // Dynamic JSON-LD structured data for rich search results
    const existingScripts = document.head.querySelectorAll('script[data-avio-seo-jsonld="true"]');
    existingScripts.forEach((node) => node.remove());

    if (jsonLd && !noindex) {
      const schemas = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
      for (const schema of schemas) {
        const script = document.createElement('script');
        script.type = 'application/ld+json';
        script.setAttribute('data-avio-seo-jsonld', 'true');
        script.textContent = JSON.stringify(schema);
        document.head.appendChild(script);
      }
    }

    return () => {
      const scripts = document.head.querySelectorAll('script[data-avio-seo-jsonld="true"]');
      scripts.forEach((node) => node.remove());
    };
  }, [
    title,
    description,
    path,
    canonicalUrl,
    type,
    image,
    noindex,
    publishedTime,
    modifiedTime,
    authorName,
    section,
    tags,
    jsonLd,
  ]);

  return null;
}
