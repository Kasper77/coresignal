export function getSiteUrl(): URL {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configuredUrl) {
    if (process.env.CORESIGNAL_REQUIRE_SITE_URL === 'true') {
      throw new Error(
        'NEXT_PUBLIC_SITE_URL is required for the public static-site build.',
      );
    }
    return new URL('http://localhost:3000');
  }

  let siteUrl: URL;
  try {
    siteUrl = new URL(configuredUrl);
  } catch {
    throw new Error('NEXT_PUBLIC_SITE_URL must be an absolute HTTP(S) URL.');
  }
  if (!['http:', 'https:'].includes(siteUrl.protocol)) {
    throw new Error('NEXT_PUBLIC_SITE_URL must use HTTP or HTTPS.');
  }

  return new URL(siteUrl.origin);
}
