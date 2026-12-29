// Ported from test/e2e/app-dir/metadata-static-file/metadata-static-file-intercepting-route.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  expectInlineSnapshot,
  loadRepoHelper,
  overlayBrowser,
} from '../../../../support/overlay.ts'

const { getCommonMetadataHeadTags, readFixtureBuffer, readFixtureText } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/metadata-static-file/utils.ts')
>('test/e2e/app-dir/metadata-static-file/utils.ts')

test.describe('metadata-files-static-output-intercepting-route', () => {
  if (process.env.__NEXT_CACHE_COMPONENTS) {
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
    test.skip('should skip test for Cache Components', () => {})
    return
  }

  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-static-file/metadata-static-file-intercepting-route.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should have correct link tags for intercepting page', async ({ browser }) => {
    await openPage(browser, next, '/intercepting')

    // Click the link to navigate to the intercepted route
    await browser.locator('a[href="/intercept-me"]').click()
    await expect
      .poll(() => browser.evaluate(() => window.location.pathname), { timeout: 60_000 })
      .toBe('/intercept-me')

    await expectInlineSnapshot(
      await getCommonMetadataHeadTags(overlayBrowser(browser)),
      `
     {
       "links": [
         {
           "href": "/favicon.ico",
           "rel": "icon",
           "type": "image/x-icon",
         },
         {
           "href": "/intercepting/(..)intercept-me/apple-icon.png",
           "rel": "apple-touch-icon",
           "type": "image/png",
         },
         {
           "href": "/intercepting/(..)intercept-me/icon.png",
           "rel": "icon",
           "type": "image/png",
         },
         {
           "href": "/manifest.json",
           "rel": "manifest",
         },
       ],
       "metas": [
         {
           "name": "twitter:card",
         },
         {
           "name": "twitter:image",
         },
         {
           "name": "twitter:image:height",
         },
         {
           "name": "twitter:image:type",
         },
         {
           "name": "twitter:image:width",
         },
         {
           "name": "viewport",
         },
         {
           "property": "og:image",
         },
         {
           "property": "og:image:height",
         },
         {
           "property": "og:image:type",
         },
         {
           "property": "og:image:width",
         },
       ],
     }
    `
    )
  })

  test('should serve static files when requested to its route for intercepting page', async () => {
    const [appleIconRes, iconRes, opengraphImageRes, twitterImageRes, sitemapRes] =
      await Promise.all([
        fetch(next.url + `/intercepting/(..)intercept-me/apple-icon.png`),
        fetch(next.url + `/intercepting/(..)intercept-me/icon.png`),
        fetch(next.url + `/intercepting/(..)intercept-me/opengraph-image.png`),
        fetch(next.url + `/intercepting/(..)intercept-me/twitter-image.png`),
        fetch(next.url + '/intercepting/(..)intercept-me/sitemap.xml'),
      ])

    // Compare response content with actual files
    const [actualAppleIcon, actualIcon, actualOpengraphImage, actualTwitterImage, actualSitemap] =
      await Promise.all([
        readFixtureBuffer('app/intercepting/(..)intercept-me/apple-icon.png'),
        readFixtureBuffer('app/intercepting/(..)intercept-me/icon.png'),
        readFixtureBuffer('app/intercepting/(..)intercept-me/opengraph-image.png'),
        readFixtureBuffer('app/intercepting/(..)intercept-me/twitter-image.png'),
        readFixtureText('app/intercepting/(..)intercept-me/sitemap.xml'),
      ])

    expect({
      appleIcon: Buffer.compare(Buffer.from(await appleIconRes.arrayBuffer()), actualAppleIcon),
      icon: Buffer.compare(Buffer.from(await iconRes.arrayBuffer()), actualIcon),
      opengraphImage: Buffer.compare(
        Buffer.from(await opengraphImageRes.arrayBuffer()),
        actualOpengraphImage
      ),
      twitterImage: Buffer.compare(
        Buffer.from(await twitterImageRes.arrayBuffer()),
        actualTwitterImage
      ),
      sitemap: await sitemapRes.text(),
    }).toEqual({
      // Buffer comparison returns 0 for equal
      appleIcon: 0,
      icon: 0,
      opengraphImage: 0,
      twitterImage: 0,
      sitemap: actualSitemap,
    })
  })
})
