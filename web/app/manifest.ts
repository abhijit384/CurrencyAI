import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CurrencyAI',
    short_name: 'CurrencyAI',
    description: 'Indian currency recognition & assistance',
    start_url: '/',
    display: 'standalone',
    background_color: '#07110e',
    theme_color: '#07110e',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
