// Ported from test/e2e/app-dir/metadata-static-file/metadata-static-file-root-route.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'
import {
  compareBody,
  getCommonMetadataHeadTags,
  readFixtureBuffer,
  readFixtureText,
} from './metadata-static-file-tags.util.ts'

// Cache Components build fails when metadata files are inside a dynamic route.
//
// Route "/dynamic/[id]": Next.js encountered uncached or runtime data in `generateMetadata()`.
//
// This prevents the page from being prerendered, leading to a slower user experience.
//
// Ways to fix this:
//   - [static] Use a static metadata export instead of `generateMetadata()`
//   - [cache] Cache the metadata with `"use cache"` in `generateMetadata()`
//   - [dynamic] Render a marker component that calls `await connection()` inside `<Suspense>` on the page
//   - [block] Set `export const instant = false` to allow a blocking route
//
// Learn more: https://nextjs.org/docs/messages/blocking-prerender-metadata-dynamic
// Error occurred prerendering page "/dynamic/[id]". Read more: https://nextjs.org/docs/messages/prerender-error
// Export encountered an error on /dynamic/[id]/page: /dynamic/[id], exiting the build.
//
// TODO: Remove this skip when metadata files are supported in dynamic routes for Cache Components.
const skip =
  Boolean(process.env.__NEXT_CACHE_COMPONENTS) &&
  'metadata files in dynamic routes are not supported with Cache Components'

test.describe('metadata-files-static-output-root-route', { skip }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-static-file/metadata-static-file-root-route.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have correct link tags for root page', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expectInlineSnapshot(
      await getCommonMetadataHeadTags(browser),
      `
     {
       "links": [
         {
           "href": "/favicon.ico",
           "rel": "icon",
           "type": "image/x-icon",
         },
         {
           "href": "/manifest.json",
           "rel": "manifest",
         },
       ],
       "metas": [
         {
           "name": "viewport",
         },
       ],
     }
    `
    )
  })

  test('should serve static files when requested to its route', async () => {
    const [faviconRes, manifestRes, robotsRes, sitemapRes] = await Promise.all([
      fetch(next.url + '/favicon.ico'),
      fetch(next.url + '/manifest.json'),
      fetch(next.url + '/robots.txt'),
      fetch(next.url + '/sitemap.xml'),
    ])

    // Compare response content with actual files
    const [actualFavicon, actualManifest, actualRobots, actualSitemap] = await Promise.all([
      readFixtureBuffer('app/favicon.ico'),
      readFixtureText('app/manifest.json'),
      readFixtureText('app/robots.txt'),
      readFixtureText('app/sitemap.xml'),
    ])

    expect({
      favicon: await compareBody(faviconRes, actualFavicon),
      manifest: await manifestRes.text(),
      robots: await robotsRes.text(),
      sitemap: await sitemapRes.text(),
    }).toEqual({
      favicon: 0, // Buffer comparison returns 0 for equal
      manifest: actualManifest,
      robots: actualRobots,
      sitemap: actualSitemap,
    })
  })
})
