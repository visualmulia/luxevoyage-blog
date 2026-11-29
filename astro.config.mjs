// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://luxevoyage-blog.vercel.app',
  integrations: [sitemap()],
});
