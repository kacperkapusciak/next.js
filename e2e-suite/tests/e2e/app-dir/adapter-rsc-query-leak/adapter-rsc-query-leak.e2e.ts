// Ported from test/e2e/app-dir/adapter-rsc-query-leak/adapter-rsc-query-leak.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

async function readText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

const readJson = async (browser: Browser, selector: string) =>
  JSON.parse((await readText(browser, selector)) ?? '')

async function click(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  await element.click()
}

test.describe('adapter query parameters', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/adapter-rsc-query-leak/adapter-rsc-query-leak.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function startBrowser(browser: Browser, url: string) {
    let act: RouterAct | undefined
    await openPage(browser, next, url, {
      permissions: [],
      beforePageLoad(page) {
        act = createRouterAct(page, { includeAppShellRequests: true })
      },
    })
    if (act === undefined) {
      throw new Error('Router act was not initialized')
    }
    return { act }
  }

  for (const { name, search, searchParams } of [
    { name: 'no search parameters', search: '', searchParams: {} },
    {
      name: 'user search parameters',
      search: '?rscSuffix=first&rscSuffix=second&shellPrefix=user&term=example',
      searchParams: {
        rscSuffix: ['first', 'second'],
        shellPrefix: 'user',
        term: 'example',
      },
    },
  ]) {
    test.describe(name, () => {
      for (const draft of [false, true]) {
        test(`preserves search parameters in the document, draft mode: ${draft}`, async ({
          browser,
        }) => {
          await startBrowser(browser, `${draft ? '/draft' : '/article/one'}${search}`)
          expect(await readText(browser, '#article')).toBe(
            `${draft ? 'Draft' : 'Published'} article one`
          )
          expect(await readJson(browser, '#query')).toEqual(searchParams)
        })
      }

      for (const draft of [false, true]) {
        test(`preserves search parameters without retrying navigation, draft mode: ${draft}`, async ({
          browser,
        }) => {
          const { act } = await startBrowser(browser, draft ? '/draft' : '/article/one')
          const href = `/article/two${search}`
          await act(
            async () => {
              await click(browser, `a[href="${href}"]`)
            },
            { includes: `${draft ? 'Draft' : 'Published'} article two` }
          )
          expect(await readText(browser, '#article')).toBe(
            `${draft ? 'Draft' : 'Published'} article two`
          )
          expect(await readJson(browser, '#query')).toEqual(searchParams)
          expect(new URL(await browser.url()).pathname).toBe('/article/two')
        })
      }

      test('preserves search parameters after a non-draft Server Action', async ({ browser }) => {
        const { act } = await startBrowser(browser, `/article/one${search}`)
        await act(async () => {
          await click(browser, '#update-cookie')
        })
        expect(await readText(browser, '#shared-render')).toBe('Cookie updated')
        expect(await readText(browser, '#article')).toBe('Published article one')
        expect(await readJson(browser, '#query')).toEqual(searchParams)
      })

      for (const locale of ['en', 'de']) {
        test(`preserves search parameters in a fallback shell document for ${locale}`, async ({
          browser,
        }) => {
          await startBrowser(browser, `/${locale}/posts/one${search}`)
          expect(await readText(browser, '#article')).toBe('Published article one')
          expect(await readJson(browser, '#query')).toEqual(searchParams)
        })
      }

      test('preserves search parameters when navigating through a fallback shell', async ({
        browser,
      }) => {
        const { act } = await startBrowser(browser, '/en/posts/one')
        const href = `/en/posts/two${search}`
        await act(
          async () => {
            await click(browser, `a[href="${href}"]`)
          },
          { includes: 'Published article two' }
        )
        expect(await readText(browser, '#article')).toBe('Published article two')
        expect(await readJson(browser, '#query')).toEqual(searchParams)
        expect(new URL(await browser.url()).pathname).toBe('/en/posts/two')
      })
    })
  }
})
