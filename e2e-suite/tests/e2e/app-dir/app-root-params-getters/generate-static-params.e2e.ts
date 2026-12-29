// Ported from test/e2e/app-dir/app-root-params-getters/generate-static-params.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { getCacheHeader } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

test.describe('app-root-param-getters - generateStaticParams', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-root-params-getters/generate-static-params.test.ts',
    setup: { files: fileRef('fixtures/generate-static-params') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should be statically prerenderable', async () => {
    const params = { lang: 'en', locale: 'us' }
    const response = await fetch(`${next.url}/${params.lang}/${params.locale}`)
    expect(response.status).toBe(200)
    expect(['HIT', 'PRERENDER']).toContain(getCacheHeader(response))
    const $ = cheerio.load(await response.text())
    expect($('p').text()).toBe(`hello world ${JSON.stringify(params)}`)
  })

  test('should be part of the static shell', async ({ browser }) => {
    const params = { lang: 'en', locale: 'us' }
    await openPage(browser, next, `/${params.lang}/${params.locale}/other/1`, {
      // prevent streaming (dynamic) content from being inserted into the DOM
      disableJavaScript: true,
    })
    const rootParams = browser.locator('main > p#root-params').first()
    await rootParams.waitFor({ timeout: 5_000 })
    await expect(rootParams).toHaveText(JSON.stringify(params))
  })

  test('should allow reading root params that were not prerendered', async () => {
    const params = { lang: 'sth', locale: 'else' }
    const response = await fetch(`${next.url}/${params.lang}/${params.locale}`)
    const $ = cheerio.load(await response.text())
    expect($('p').text()).toBe(`hello world ${JSON.stringify(params)}`)
  })

  test('should allow reading root params inside generateStaticParams', async () => {
    // The [slug] segment's generateStaticParams uses `lang()` to produce
    // slugs like "en-post". If root params are available during
    // generateStaticParams, this page should be statically prerenderable.
    const response = await fetch(next.url + '/en/us/other/en-post')
    expect(response.status).toBe(200)
    const $ = cheerio.load(await response.text())
    expect($('#root-params').text()).toBe(JSON.stringify({ lang: 'en', locale: 'us' }))
    expect($('#dynamic-params').text()).toBe('en-post')
  })
})
