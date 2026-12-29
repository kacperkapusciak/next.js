// Ported from test/production/bundle-size/bundle-size.test.ts
import { createRequire } from 'node:module'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const getGzipSize: { sync(input: Buffer): number } = createRequire(import.meta.url)(
  'next/dist/compiled/gzip-size'
)

test.describe('bundle-size', () => {
  const next = createNextApp({ source: 'test/production/bundle-size/bundle-size.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO bring these numbers down for Turbopack, especially the softnav one
  // TODO these numbers simply change too often right now
  const BASE_SIZES: Record<'pages' | 'app' | 'appClient', number | undefined> = {
    pages: undefined, // process.env.IS_TURBOPACK_TEST ? 111_000 : 101_000,
    app: undefined, // process.env.IS_TURBOPACK_TEST ? 119_000 : 106_000,
    appClient: undefined, // process.env.IS_TURBOPACK_TEST ? 123_000 : 110_000,
  }

  /** Opens a page and collects the JS chunks it loads from then on. */
  async function openAndRecord(browser: Browser, path: string) {
    const recorded = { jsResources: [] as Promise<string>[] }
    await openPage(browser, next, path, {
      beforePageLoad(page) {
        page.on('response', (res) => {
          const url = new URL(res.url())
          if (url.pathname.includes('/chunks/') && url.pathname.endsWith('.js')) {
            recorded.jsResources.push(res.text())
          }
        })
      },
    })
    return recorded
  }

  async function expectMain(browser: Browser, text: string) {
    await browser.locator('main').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('main').first()).toContainText(text, { timeout: 3_000 })
  }

  for (const { title, from, fromInitialJs, to, softNavJs, toInitialJs } of [
    {
      title: 'Pages Router: between identical pages',
      from: '/pages/a',
      to: '/pages/b',
      fromInitialJs: BASE_SIZES.pages,
      toInitialJs: BASE_SIZES.pages,
      softNavJs: isTurbopack ? 12_000 : 500,
    },
    {
      title: 'App Router: between RSC-only identical pages',
      from: '/app/a',
      to: '/app/b',
      fromInitialJs: BASE_SIZES.app,
      toInitialJs: BASE_SIZES.app,
      softNavJs: isTurbopack ? 0 : 1000,
    },
    {
      title: 'App Router: adding a client component',
      from: '/app/a',
      to: '/app/client-b',
      fromInitialJs: BASE_SIZES.app,
      toInitialJs: BASE_SIZES.appClient,
      softNavJs: isTurbopack ? 8_000 : 5_000,
    },
    {
      title: 'App Router: between identical pages with a client component',
      from: '/app/client-a',
      to: '/app/client-b',
      fromInitialJs: BASE_SIZES.appClient,
      toInitialJs: BASE_SIZES.appClient,
      softNavJs: isTurbopack ? 0 : 0,
    },
  ]) {
    test(`should not load too much: ${title}`, async ({ browser }) => {
      {
        const recorded = await openAndRecord(browser, from)
        await expectMain(browser, 'this is a')

        const initialJsResourceSize = await getResourceSize(recorded.jsResources)

        expect(initialJsResourceSize).toBeGreaterThan(10_000)
        if (fromInitialJs !== undefined) {
          expect(initialJsResourceSize).toBeLessThanOrEqual(fromInitialJs)
        }

        recorded.jsResources = []

        await browser.locator(`[href="${to}"]`).first().click({ timeout: 5_000 })
        await expectMain(browser, 'this is b')

        const softNavJsResourceSize = await getResourceSize(recorded.jsResources)

        expect(softNavJsResourceSize).toBeLessThanOrEqual(softNavJs)
      }

      {
        const recorded = await openAndRecord(browser, to)
        await expectMain(browser, 'this is b')

        const initialJsResourceSize = await getResourceSize(recorded.jsResources)

        expect(initialJsResourceSize).toBeGreaterThan(10_000)
        if (toInitialJs !== undefined) {
          expect(initialJsResourceSize).toBeLessThanOrEqual(toInitialJs)
        }
      }
    })
  }
})

async function getResourceSize(resources: Promise<string>[]) {
  const texts = await Promise.all(resources)
  return texts.reduce((acc, text) => acc + getGzipSize.sync(Buffer.from(text)), 0)
}
