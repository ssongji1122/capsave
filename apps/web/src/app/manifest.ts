import type { MetadataRoute } from 'next';
import { APP_NAME, APP_NAME_KO, ARCHIVE_PROMISE } from '@scrave/shared';

const APP_BACKGROUND = '#FFFFFF';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME} ${APP_NAME_KO}`,
    short_name: 'Scrave',
    description: ARCHIVE_PROMISE,
    lang: 'ko',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    background_color: APP_BACKGROUND,
    theme_color: APP_BACKGROUND,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
