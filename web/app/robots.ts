import type { MetadataRoute } from 'next';
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/dashboard',
        '/history',
        '/profile',
        '/settings',
        '/verify',
        '/reset-password',
      ],
    },
    sitemap: (process.env.SITE_URL || 'http://localhost:3000') + '/sitemap.xml',
  };
}
