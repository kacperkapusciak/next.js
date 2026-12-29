// Ported from test/e2e/app-dir/draft-mode-resume-data-cache/draft-mode-resume-data-cache.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { createRouterAct } from '../../../../support/router-act.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

/** `elementById(id).text()`: waits for the first visible match, then reads once. */
async function textById(browser: Browser, id: string) {
  const element = browser.locator(`#${id}:visible`).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

test.describe('draft-mode-resume-data-cache', { skip: forceGate('prefetching') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/draft-mode-resume-data-cache/draft-mode-resume-data-cache.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function render$(pathname: string) {
    return cheerio.load(await (await fetch(next.url + pathname)).text())
  }

  async function openArticle(
    browser: Browser,
    pathname: string,
    isDraftModeEnabled: boolean,
    disableJavaScript = false
  ) {
    let page!: LivePage
    await openPage(
      browser,
      next,
      `/draft?enabled=${isDraftModeEnabled ? '1' : '0'}&redirectTo=${encodeURIComponent(pathname)}`,
      {
        disableJavaScript,
        async beforePageLoad(browserPage) {
          page = browserPage
        },
      }
    )
    return {
      page,
      act: createRouterAct(page, { includeAppShellRequests: true }),
    }
  }

  test('renders fresh draft documents without cache miss warnings and preserves values for requests without draft mode', async ({
    browser,
  }) => {
    const initialDocument = await render$('/article/a')
    const initialLayoutValue = initialDocument('#layout-content').text()
    const initialPageValue = initialDocument('#page-content').text()
    const outputIndex = (await next.get<string>('cliOutput')).length
    await openArticle(browser, '/article/a', true)

    expect(await textById(browser, 'current-mode')).toBe('DRAFT')
    const draftLayout = await textById(browser, 'layout-content')
    const draftPage = await textById(browser, 'page-content')
    expect(draftLayout).toMatch(/^draft:layout:/)
    expect(draftPage).toMatch(/^draft:article:a:/)

    await browser.reload()
    expect(await textById(browser, 'layout-content')).not.toBe(draftLayout)
    expect(await textById(browser, 'page-content')).not.toBe(draftPage)

    const documentWithoutDraftMode = await render$('/article/a')
    expect(documentWithoutDraftMode('#current-mode').text()).toBe('PUBLISHED')
    expect(documentWithoutDraftMode('#layout-content').text()).toBe(initialLayoutValue)
    expect(documentWithoutDraftMode('#page-content').text()).toBe(initialPageValue)
    if (isNextStart) {
      expect((await next.get<string>('cliOutput')).slice(outputIndex)).not.toContain(
        'Unexpected cache miss after cache warming phase'
      )
    }
  })

  test('requests fresh draft data when navigating to another page and returning', async ({
    browser,
  }) => {
    const { act } = await openArticle(browser, '/article/a', true)
    const initialValue = await textById(browser, 'page-content')

    await act(
      async () => {
        await browser.locator('a[href="/article/b"]:visible').first().click()
      },
      { includes: 'DRAFT' }
    )
    expect(await textById(browser, 'page-content')).toMatch(/^draft:article:b:/)

    await act(
      async () => {
        await browser.locator('a[href="/article/a"]:visible').first().click()
      },
      { includes: 'DRAFT' }
    )
    const returnedValue = await textById(browser, 'page-content')
    expect(returnedValue).toMatch(/^draft:article:a:/)
    expect(returnedValue).not.toBe(initialValue)
  })

  test('renders draft data after an action enables draft mode and normal data after it disables draft mode', async ({
    browser,
  }) => {
    const { act } = await openArticle(browser, '/article/a', false)
    const publishedValue = await textById(browser, 'page-content')
    expect(publishedValue).toMatch(/^published:article:a:/)

    await act(
      async () => {
        await browser.locator('#enable-draft').click()
      },
      { includes: 'DRAFT' }
    )
    expect(await textById(browser, 'current-mode')).toBe('DRAFT')
    expect(await textById(browser, 'page-content')).toMatch(/^draft:article:a:/)

    await act(
      async () => {
        await browser.locator('#disable-draft').click()
      },
      { includes: 'PUBLISHED' }
    )
    expect(await textById(browser, 'current-mode')).toBe('PUBLISHED')
    expect(await textById(browser, 'page-content')).toMatch(/^published:article:a:/)
  })

  test('renders fresh draft data after a progressively enhanced action enables draft mode', async ({
    browser,
  }) => {
    const { page } = await openArticle(browser, '/article/a', false, true)
    expect(await textById(browser, 'page-content')).toMatch(/^published:article:a:/)

    const pendingResponse = page.waitForResponse(
      (response) => response.request().method() === 'POST'
    )
    await browser.locator('#enable-draft').click()
    const response = await pendingResponse
    expect(response.status()).toBe(200)
    const renderedPage = cheerio.load(await response.text())
    expect(renderedPage('#page-content').text()).toMatch(/^draft:article:a:/)
    expect(renderedPage('#current-mode').text()).toBe('DRAFT')
  })
})
