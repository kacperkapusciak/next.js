// Ported from test/e2e/script-loader/script-loader.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'

test.describe('script-loader', () => {
  const next = createNextApp({ source: 'test/e2e/script-loader/script-loader.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  const follow = (browser: Browser, href: string) =>
    browser.locator(`[href="${href}"]`).first().click()

  async function expectEndScript(browser: Browser, selector: string, endSelector: string) {
    const script = browser.locator(selector).first()
    await script.waitFor({ state: 'attached', timeout: 5_000 })
    await expect(async () => {
      expect(await script.getAttribute('data-nscript')).toBeDefined()
      expect(await browser.locator(endSelector).count()).toBe(1)
    }).toPass({ timeout: 3_000 })
  }

  // TODO: We will refactor the next/script to be strict mode resilient
  // Don't skip the test case for development mode (strict mode) once refactoring is finished
  test('priority afterInteractive', async ({ browser }) => {
    await openPage(browser, next, '/')

    const expectScript = (scriptID: string) =>
      expectEndScript(browser, `script#${scriptID}`, `#__NEXT_DATA__ ~ script#${scriptID}`)

    // afterInteractive script in page
    await expectScript('scriptAfterInteractive')
    // afterInteractive script in _document
    await expectScript('documentAfterInteractive')
  })

  test('priority lazyOnload', async ({ browser }) => {
    await openPage(browser, next, '/page3')

    await browser.locator('#onload-div').waitFor({ state: 'attached', timeout: 10_000 })

    async function expectScript(scriptId: string, css?: string) {
      if (css) {
        await browser
          .locator(`link[href="${css}"]`)
          .first()
          .waitFor({ state: 'attached', timeout: 5_000 })
      }
      await expectEndScript(browser, `script#${scriptId}`, `#__NEXT_DATA__ ~ #${scriptId}`)
    }

    // lazyOnload script in page
    await expectScript(
      'scriptLazyOnload',
      'https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css'
    )
    // lazyOnload script in _document
    await expectScript('documentLazyOnload')
  })

  function expectBeforeInteractive($: ReturnType<typeof cheerio.load>, id: string) {
    const script = $(`#${id}`)

    expect(script.length).toBe(1)
    expect(script.attr('data-nscript')).toBeDefined()

    let scriptCount: number
    if (next.isTurbopack) {
      if (isNextDev) {
        scriptCount =
          $(`#${id} ~ script[src^="/_next/static/chunks/%5Broot-of-the-server%5D__"]`).length +
          $(`#${id} ~ script[src^="/_next/static/immutable/chunks/%5Broot-of-the-server%5D__"]`)
            .length
      } else {
        scriptCount =
          $(`#${id} ~ script[src^="/_next/static/chunks/"]`).length +
          $(`#${id} ~ script[src^="/_next/static/immutable/chunks/"]`).length
      }
    } else {
      scriptCount = $(`#${id} ~ script[src^="/_next/static/chunks/main"]`).length
    }
    expect(scriptCount).toBeGreaterThan(0)
  }

  test('priority beforeInteractive', async () => {
    const $ = await render$('/page1')

    expectBeforeInteractive($, 'scriptBeforeInteractive')
  })

  // Warning - Will be removed in the next major release
  test('priority beforeInteractive - older version', async () => {
    const $ = await render$('/page6')

    expectBeforeInteractive($, 'scriptBeforePageRenderOld')
  })

  test('priority beforeInteractive on navigate', async ({ browser }) => {
    await openPage(browser, next, '/')

    // beforeInteractive scripts should load once
    const documentBIScripts = browser.locator('[src$="scriptBeforeInteractive"]')
    expect(await documentBIScripts.count()).toBe(2)

    await follow(browser, '/page1')

    await browser.locator('.container').first().waitFor({ timeout: 10_000 })

    // Ensure beforeInteractive script isn't duplicated on navigation
    expect(await documentBIScripts.count()).toBe(2)
  })

  test('onload fires correctly', async ({ browser }) => {
    await openPage(browser, next, '/page4')
    const onloadDiv = browser.locator('#onload-div-1')

    await onloadDiv.waitFor({ timeout: 5_000 })
    await expect(onloadDiv).toHaveText('initialaaabbbccc', { timeout: 3_000 })

    // Navigate to different page and back
    await follow(browser, '/page9')
    await follow(browser, '/page4')

    await onloadDiv.waitFor({ timeout: 10_000 })
    // onload should only be fired once, not on sequential re-mount
    expect(await onloadDiv.textContent()).toBe('initial')
  })

  test('priority beforeInteractive with inline script', async () => {
    const $ = await render$('/page5')

    const script = $('#inline-before')
    expect(script.length).toBe(1)

    // css bundle is only generated in production, so only perform inline script position check in production
    if (!isNextDev) {
      expect(
        $(`#inline-before ~ link[href^="/_next/static/"]`).filter((i, element) =>
          Boolean($(element).attr('href')?.includes('.css'))
        ).length +
          $(`#inline-before ~ link[href^="/_next/static/immutable/"]`).filter((i, element) =>
            Boolean($(element).attr('href')?.includes('.css'))
          ).length
      ).toBeGreaterThan(0)
    }
  })

  test('priority beforeInteractive with inline script should execute', async ({ browser }) => {
    await openPage(browser, next, '/page7', { recordLogs: true })

    await expect(async () => {
      const logs = await browserLogs(browser)
      // not only should inline script run, but also should only run once
      expect(
        logs.filter((log) => log.message.includes('beforeInteractive inline script run')).length
      ).toBe(1)
    }).toPass({ timeout: 3_000 })
  })

  test('Does not duplicate inline scripts', async ({ browser }) => {
    await openPage(browser, next, '/')

    // Navigate away and back to page
    await follow(browser, '/page5')
    await follow(browser, '/')
    await follow(browser, '/page5')

    await browser.locator('.container').first().waitFor({ timeout: 10_000 })

    const text = browser.locator('#text').first()
    await text.waitFor({ timeout: 5_000 })
    await expect(text).toHaveText('abc', { timeout: 3_000 })
  })

  test('onReady fires after load event and then on every subsequent re-mount', async ({
    browser,
  }) => {
    await openPage(browser, next, '/page8')
    const text = browser.locator('#text').first()

    await text.waitFor({ timeout: 5_000 })
    await expect(text).toHaveText('aaa', { timeout: 3_000 })

    // Navigate to different page and back
    await follow(browser, '/page9')
    await follow(browser, '/page8')

    await browser.locator('.container').first().waitFor({ timeout: 10_000 })
    await text.waitFor({ timeout: 5_000 })
    await expect(text).toHaveText('aaa', { timeout: 3_000 })
  })

  // https://github.com/vercel/next.js/issues/39993
  test('onReady should only fires once after loaded (issue #39993)', async ({ browser }) => {
    await openPage(browser, next, '/page10')

    await expect(async () => {
      expect(await browser.evaluate('window.remoteScriptsOnReadyCalls')).toBe(1)
      expect(await browser.evaluate('window.inlineScriptsOnReadyCalls')).toBe(1)
    }).toPass({ timeout: 3_000 })
  })
})
