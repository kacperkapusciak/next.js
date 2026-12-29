// Ported from test/development/pages-dir/client-navigation/head.test.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

const readTitle = (browser: Browser) => browser.evaluate<string>('document.title')

async function expectScriptsExecutedOnce(browser: Browser) {
  expect(Number(await browser.evaluate('window.__test_async_executions'))).toBe(1)
  expect(Number(await browser.evaluate('window.__test_defer_executions'))).toBe(1)
}

const expectDescription = (browser: Browser, content: string) =>
  expect(browser.locator('meta[name="description"]')).toHaveAttribute('content', content)

test.describe('updating <Head /> while client routing', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/head.test.ts',
    setup: {
      files: fileRef('fixture'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  for (const bool of [true, false]) {
    test(`should handle boolean async prop in next/head client-side: ${bool}`, async ({
      browser,
    }) => {
      await openPage(browser, next, '/head')
      const value = await browser.evaluate(
        `document.querySelector('script[src="/test-async-${JSON.stringify(bool)}.js"]').async`
      )

      expect(value).toBe(bool)
    })
  }

  test('should only execute async and defer scripts once', async ({ browser }) => {
    await openPage(browser, next, '/head')

    await browser.locator('h1').waitFor()
    await setTimeout(2000)
    await expectScriptsExecutedOnce(browser)

    await browser.locator('#reverseScriptOrder').click()
    await setTimeout(2000)

    await expectScriptsExecutedOnce(browser)

    await browser.locator('#toggleScript').click()
    await setTimeout(2000)

    await expectScriptsExecutedOnce(browser)
  })

  test('should warn when stylesheets or scripts are in head', async ({ browser }) => {
    await openPage(browser, next, '/head', { recordLogs: true })

    await browser.locator('h1').waitFor()
    await expect(async () => {
      let foundStyles = false
      let foundScripts = false
      const logs: string[] = []
      for (const { message } of await browserLogs(browser)) {
        if (message.includes('Do not add stylesheets using next/head')) {
          foundStyles = true
          logs.push(message)
        }
        if (message.includes('Do not add <script> tags using next/head')) {
          foundScripts = true
          logs.push(message)
        }
      }

      expect(foundStyles).toEqual(true)
      expect(foundScripts).toEqual(true)

      // Warnings are unique
      expect(logs.length).toEqual(new Set(logs).size)
    }).toPass({ timeout: 3_000 })
  })

  test('should warn when scripts are in head', async ({ browser }) => {
    await openPage(browser, next, '/head', { recordLogs: true })
    await browser.locator('h1').waitFor()
    await expect
      .poll(
        async () =>
          (await browserLogs(browser)).some(({ message }) =>
            message.includes('Use next/script instead')
          ),
        { timeout: 3_000 }
      )
      .toEqual(true)
  })

  test('should not warn when application/ld+json scripts are in head', async ({ browser }) => {
    await openPage(browser, next, '/head-with-json-ld-snippet', { recordLogs: true })
    await browser.locator('h1').waitFor()
    await setTimeout(1000)
    const logs = await browserLogs(browser)
    expect(logs.some(({ message }) => message.includes('Use next/script instead'))).toEqual(false)
  })

  test('should update head during client routing', async ({ browser }) => {
    await openPage(browser, next, '/nav/head-1')
    await expectDescription(browser, 'Head One')

    await browser.locator('#to-head-2').click()
    await browser.locator('#head-2').waitFor({ timeout: 3_000 })
    await expectDescription(browser, 'Head Two')

    await browser.locator('#to-head-1').click()
    await browser.locator('#head-1').waitFor({ timeout: 3_000 })
    await expectDescription(browser, 'Head One')

    await browser.locator('#to-head-3').click()
    await browser.locator('#head-3').waitFor({ timeout: 3_000 })
    await expectDescription(browser, 'Head Three')
    expect(await readTitle(browser)).toBe('')

    await browser.locator('#to-head-1').click()
    await browser.locator('#head-1').waitFor({ timeout: 3_000 })
    await expectDescription(browser, 'Head One')
  })

  test('should update title during client routing', async ({ browser }) => {
    await openPage(browser, next, '/nav/head-1')
    expect(await readTitle(browser)).toBe('this is head-1')

    await browser.locator('#to-head-2').click()
    await browser.locator('#head-2').waitFor({ timeout: 3_000 })
    expect(await readTitle(browser)).toBe('this is head-2')

    await browser.locator('#to-head-1').click()
    await browser.locator('#head-1').waitFor({ timeout: 3_000 })
    expect(await readTitle(browser)).toBe('this is head-1')
  })

  test('should update head when unmounting component', async ({ browser }) => {
    await openPage(browser, next, '/head-dynamic')
    expect(await readTitle(browser)).toBe('B')
    await browser.locator('button').first().click()
    expect(await readTitle(browser)).toBe('A')
    await browser.locator('button').first().click()
    expect(await readTitle(browser)).toBe('B')
  })
})
