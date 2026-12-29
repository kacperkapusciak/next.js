// Ported from test/e2e/app-dir/mpa-server-action-html/mpa-server-action-html.test.ts
import { test, type Browser, type PageResponse } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const waitForPost = (browser: Browser) =>
  browser.waitForResponse((response) => response.request.method === 'POST', { timeout: 60_000 })

/** Clicks a submit button and returns the response to its POST. */
async function submit(browser: Browser, selector: string) {
  const [response] = await Promise.all([
    waitForPost(browser),
    browser.locator(selector).click({ timeout: 5_000 }),
  ])
  return response
}

async function readDocument(response: PageResponse, status = 200) {
  expect(response.status).toBe(status)
  const html = await response.text()
  expect(html).toMatch(/<!doctype html>/i)
  expect(html).toMatch(/<html[\s>]/i)
  expect(html).toMatch(/<body[\s>]/i)
  expect(html.slice(-'</html>'.length)).toBe('</html>')
  const $ = cheerio.load(html)
  expect($('#static-shell').text()).toBe('MPA action page')
  return $
}

async function readText(browser: Browser, selector: string) {
  await browser.locator(selector).waitFor({ timeout: 5_000 })
  return (await browser.locator(selector).textContent())!
}

test.describe('mpa-server-action-html', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/mpa-server-action-html/mpa-server-action-html.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const openWithoutJavaScript = (browser: Browser, pathname = '/') =>
    openPage(browser, next, pathname, { disableJavaScript: true })

  test('returns a complete document after a plain action with bound arguments', async ({
    browser,
  }) => {
    await openWithoutJavaScript(browser)
    const $ = await readDocument(await submit(browser, '#submit-plain'))
    expect($('#submitted-message').text()).toBe('bound:Ada')
  })

  test.each([
    ['/', 'static'],
    ['/dynamic-form', 'dynamic'],
    ['/data-only', 'data'],
    ['/blocking', 'blocking'],
  ])(
    'renders returned form state in a complete document on %s',
    async (pathname, name, { browser }) => {
      await openWithoutJavaScript(browser, pathname)
      for (const count of [1, 2]) {
        const [response] = await Promise.all([
          waitForPost(browser),
          browser.evaluate((selector: string) => {
            document.querySelector(selector)!.closest('form')!.requestSubmit()
            return null
          }, `#submit-${name}`),
        ])
        const $ = await readDocument(response)
        expect($(`#state-${name}`).text()).toBe(`${count}:${name}:Ada`)
        await expect(browser.locator(`#state-${name}`)).toHaveText(`${count}:${name}:Ada`)
      }
    }
  )

  test('returns a complete not-found document after an MPA form submission', async ({
    browser,
  }) => {
    await openWithoutJavaScript(browser)
    const $ = await readDocument(await submit(browser, '#submit-not-found'), 404)
    expect($('#not-found-message').text()).toBe('MPA action not found')
  })

  test(
    'reuses prerendered cache values from the RDC after an MPA form submission',
    { skip: forceGate('!dev') },
    async ({ browser }) => {
      await openWithoutJavaScript(browser)
      const initialLayout = await readText(browser, '#layout-value')
      const initialContent = await readText(browser, '#content-value')
      const $ = await readDocument(await submit(browser, '#submit-static'))
      expect($('#layout-value').text()).toBe(initialLayout)
      expect($('#content-value').text()).toBe(initialContent)
      expect($('#state-static').text()).toBe('1:static:Ada')
    }
  )

  test('uses fresh invalidated data while preserving unrelated cached values', async ({
    browser,
  }) => {
    await openWithoutJavaScript(browser)
    const initialLayout = await readText(browser, '#layout-value')
    const initialContent = await readText(browser, '#content-value')
    const $ = await readDocument(await submit(browser, '#submit-invalidate'))
    expect($('#content-value').text()).not.toBe(initialContent)
    expect($('#layout-value').text()).toBe(initialLayout)
    expect($('#state-invalidate').text()).toBe('1:invalidate:Ada')
  })

  test('preserves form state through an MPA form submission, hydration, and a fetch action', async ({
    browser,
  }) => {
    let releaseScripts!: () => void
    let notifyBlockedScript!: () => void
    let scriptsReleased = false
    const scriptsReady = new Promise<void>((resolve) => {
      releaseScripts = resolve
    })
    const scriptBlocked = new Promise<void>((resolve) => {
      notifyBlockedScript = resolve
    })
    try {
      await openPage(browser, next, '/', {
        waitHydration: false,
        waitUntil: 'commit',
        async beforePageLoad(page) {
          await page.route('**/_next/**/*.js*', async (route) => {
            if (!scriptsReleased) {
              notifyBlockedScript()
              await scriptsReady
            }
            await route.continue().catch(() => {})
          })
        },
      })
      await browser.locator('#submit-static').waitFor({ timeout: 60_000 })
      await scriptBlocked
      const response = await submit(browser, '#submit-static')
      expect(response.request.headers['next-action']).toBeUndefined()
      const $ = await readDocument(response)
      expect($('#state-static').text()).toBe('1:static:Ada')
      scriptsReleased = true
      releaseScripts()
      await browser.locator('#hydrated-static').waitFor({ timeout: 10_000 })
      await expect(browser.locator('#state-static')).toHaveText('1:static:Ada')
      const fetchResponse = await submit(browser, '#submit-static')
      expect(fetchResponse.request.headers['next-action']).toEqual(expect.any(String))
      expect(fetchResponse.headers['content-type']).toContain('text/x-component')
      await expect(browser.locator('#state-static')).toHaveText('2:static:Ada', {
        timeout: 3_000,
      })
    } finally {
      scriptsReleased = true
      releaseScripts()
    }
  })
})
