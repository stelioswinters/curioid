import { defineConfig } from 'astro/config';

// The current site is served from /curioid/. This base remains explicit so
// static assets and deep links behave correctly under the existing path.
export default defineConfig({
  site: 'https://stelioswinters.com',
  base: '/curioid',
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
});
