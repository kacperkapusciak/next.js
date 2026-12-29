// Ported from test/e2e/app-dir/metadata-streaming-static-generation/metadata-streaming-static-generation.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'
const isPPREnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

// This suite only covers behavior without Cache Components.
test.describe(
  'app-dir - metadata-streaming-static-generation',
  { skip: isPPREnabled && 'only covers behavior without Cache Components' },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/metadata-streaming-static-generation/metadata-streaming-static-generation.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render$ = async (path: string, init?: RequestInit) =>
      cheerio.load(await (await fetch(next.url + path, init)).text())

    if (!isNextDev && !isNextDeploy) {
      // Precondition for the following tests in build mode.
      // This test is only useful for non-PPR mode as in PPR mode those routes
      // are all listed in the prerender manifest.
      test('should generate all pages static', async () => {
        const prerenderManifest = JSON.parse(
          await next.call<string>('readFile', '.next/prerender-manifest.json')
        )
        const staticRoutes = prerenderManifest.routes
        expect(Object.keys(staticRoutes).sort()).toEqual([
          '/',
          '/_global-error',
          '/_not-found',
          '/slow/static',
          '/suspenseful/static',
        ])
      })
    }

    if (isNextDev) {
      // In development it's still dynamic rendering that metadata will be inserted into body
      test.describe('static pages (development)', () => {
        test('should contain async generated metadata in body for simple static page', async () => {
          const $ = await render$('/')
          expect($('body title').text()).toBe('index page')
        })

        test('should contain async generated metadata in body for slow static page', async () => {
          const $ = await render$('/slow/static')
          expect($('body title').text()).toBe('slow page - static')
        })

        test('should contain async generated metadata in body static page with suspenseful content', async () => {
          const $ = await render$('/suspenseful/static')
          expect($('body title').text()).toBe('suspenseful page - static')
        })
      })
    } else {
      test.describe('static pages (production)', () => {
        test('should contain async generated metadata in head for simple static page', async () => {
          const $ = await render$('/')
          expect($('head title').text()).toBe('index page')
        })

        test('should contain async generated metadata in head for slow static page', async () => {
          const $ = await render$('/slow/static')
          expect($('head title').text()).toBe('slow page - static')
        })

        test('should contain async generated metadata in head static page with suspenseful content', async () => {
          const $ = await render$('/suspenseful/static')
          expect($('head title').text()).toBe('suspenseful page - static')
        })
      })
    }

    test.describe('dynamic pages', () => {
      test('should contain async generated metadata in body for simple dynamics page', async () => {
        const $ = await render$('/suspenseful/dynamic')
        expect($('body title').text()).toBe('suspenseful page - dynamic')
      })

      test('should contain async generated metadata in body for suspenseful dynamic page', async () => {
        const $ = await render$('/slow/dynamic')
        expect($('body title').text()).toBe('slow page - dynamic')
      })
    })

    test.describe('dynamic pages with html limited bots', () => {
      test('should contain stream metadata in head for suspenseful dynamic page', async ({
        browser,
      }) => {
        const $ = await render$('/suspenseful/dynamic', {
          headers: {
            'User-Agent': 'Discordbot/2.0;',
          },
        })
        expect($('head title').text()).toBe('suspenseful page - dynamic')
        // Ensure it's suspenseful content
        expect($('.suspenseful-layout').text()).toBe('')

        // Can still render the suspenseful content with browser
        await openPage(browser, next, '/suspenseful/dynamic')
        await browser.locator('.suspenseful-layout').waitFor({ timeout: 5_000 })
        await expect(browser.locator('.suspenseful-layout')).toHaveText('suspenseful - dynamic', {
          timeout: 3_000,
        })
      })

      test('should contain async generated metadata in head for simple dynamic page', async () => {
        const $ = await render$('/slow/dynamic', {
          headers: {
            'User-Agent': 'Discordbot/2.0;',
          },
        })
        expect($('head title').text()).toBe('slow page - dynamic')
      })
    })
  }
)
