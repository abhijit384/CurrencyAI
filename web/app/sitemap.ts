import type { MetadataRoute } from 'next';
export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/accessibility', '/technology', '/wearable', '/download', '/privacy', '/terms'].map(
    (route) => ({
      url: (process.env.SITE_URL || 'http://localhost:3000') + route,
      changeFrequency: 'monthly',
      priority: route ? 0.7 : 1,
    }),
  );
}
