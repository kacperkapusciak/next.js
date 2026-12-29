// Ported from test/e2e/app-dir/trailingslash/trailingslash.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

const isCacheComponentsEnabled = process.env.__NEXT_CACHE_COMPONENTS === 'true'

test.describe('app-dir trailingSlash handling', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/trailingslash/trailingslash.test.ts',
    setup: {
      buildArgs: [
        '--debug-build-paths',
        isCacheComponentsEnabled
          ? '!app/[lang]/legacy/page.js'
          : '!app/[lang]/cache-components/page.js',
      ],
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('should redirect route when requesting it directly', async () => {
    const res = await fetch(next.url + '/a', {
      redirect: 'manual',
    })
    expect(res.status).toBe(308)
    expect(new URL(res.headers.get('location')!, next.url).pathname).toBe('/a/')
  })

  test('should render link with trailing slash', async () => {
    const $ = await render('/')

    expect($('#to-a-trailing-slash').attr('href')).toBe('/a/')
  })

  test('should contain trailing slash to canonical url', async () => {
    const $ = await render('/')
    expect($(`link[rel="canonical"]`).attr('href')).toBe('http://trailingslash.com/')

    const $a = await render('/a')
    expect($a(`link[rel="canonical"]`).attr('href')).toBe('http://trailingslash.com/a/')
  })

  test('should redirect route when requesting it directly by browser', async ({ browser }) => {
    await openPage(browser, next, '/a')
    await expect(await element(browser, '#a-page', 10_000)).toHaveText('A page')
  })

  test('should redirect route when clicking link', async ({ browser }) => {
    await openPage(browser, next, '/')
    await (await element(browser, '#to-a-trailing-slash')).click()
    await expect(await element(browser, '#a-page', 10_000)).toHaveText('A page')
  })

  test('should not add trailing slash to external url or relative url with query', async () => {
    const $ = await render('/metadata')
    expect($('[rel="canonical"]').attr('href')).toBe(
      'http://trailingslash.com/metadata?query=string'
    )
    expect($('[property="og:url"]').attr('content')).toBe(
      'http://trailingslash-another.com/metadata'
    )
  })

  test.each([{ withSlash: true }, { withSlash: false }])(
    'should revalidate a page with generated static params (withSlash=$withSlash)',
    async ({ withSlash }, { browser }) => {
      const generatedAt = async () => (await element(browser, '#generated-at')).textContent()

      await openPage(browser, next, '/en')
      const initialGeneratedAt = await generatedAt()

      expect(Date.parse(initialGeneratedAt!)).not.toBe(NaN)

      if (!next.isNextDev) {
        await browser.reload()

        const refreshedGeneratedAt = await generatedAt()

        // A previous test can trigger revalidation right before this one starts.
        // Assert the page is stable across consecutive refreshes instead of
        // requiring the very first refresh to always match the initial load.
        await expect(async () => {
          await browser.reload()
          expect(await generatedAt()).toBe(refreshedGeneratedAt)
        }).toPass({ timeout: 3_000 })
      }

      await (
        await element(
          browser,
          withSlash ? '#revalidate-button-with-slash' : '#revalidate-button-no-slash'
        )
      ).click()

      await expect(await element(browser, '#revalidate-result')).toContainText('Revalidated')

      await expect(async () => {
        await browser.reload()
        const latestGeneratedAt = await generatedAt()
        expect(Date.parse(latestGeneratedAt!)).not.toBe(NaN)
        expect(latestGeneratedAt).not.toBe(initialGeneratedAt)
      }).toPass({ timeout: 3_000 })
    }
  )
})
