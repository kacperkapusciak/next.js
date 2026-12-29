// Ported from test/development/app-dir/lazy-dynamic-nested-imports/lazy-dynamic-nested-imports.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Every page lazily imports a, b and c. a and c lazily import x, b lazily imports y, which lazily
// imports x, and x lazily imports x2. So x is reached from several nested parents on every page.
const LEVELS = ['a', 'b', 'c', 'y', 'x', 'x2'].map((level) => `level-${level}`)
const PAGES = [0, 1, 2, 3, 4].map((i) => `/page-${i}`)

test.describe('lazy-dynamic-nested-imports', { skip: !isTurbopack && 'needs Turbopack' }, () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/lazy-dynamic-nested-imports/lazy-dynamic-nested-imports.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('server-renders every nested level', async () => {
    for (const page of PAGES) {
      const $ = cheerio.load(await (await fetch(next.url + page)).text())
      for (const level of LEVELS) {
        const texts = $(`.${level}-text`)
          .toArray()
          .map((element) => $(element).text())
        expect(texts.length).toBeGreaterThan(0)
        expect(texts.every((text) => text === level)).toBe(true)
      }
    }
  })

  test('hydrates every nested level without failed requests', async ({ browser }) => {
    for (const page of PAGES) {
      const failed: string[] = []
      await openPage(browser, next, page, {
        beforePageLoad(p) {
          p.on('response', (response) => {
            if (response.status() >= 400) {
              failed.push(`${response.status()} ${response.url()}`)
            }
          })
          p.on('requestfailed', (request) => {
            const errorText = request.failure()?.errorText ?? 'request failed'
            // Some chunk requests are aborted by the browser while lazy imports activate, also
            // without this fix; a cancelled request is not a failed one.
            if (errorText !== 'net::ERR_ABORTED') {
              failed.push(`${errorText} ${request.url()}`)
            }
          })
        },
      })
      // Activating the nested lazy imports can rebuild and reload the page several times, which
      // resets every button, so allow more than the default 3s for it to settle.
      await expect(async () => {
        // Buttons only react once their level has hydrated; click the ones that haven't yet.
        const labels = await browser.evaluate(() => {
          const buttons = [...document.querySelectorAll<HTMLButtonElement>('button.level-button')]
          for (const button of buttons) {
            if (!button.textContent!.endsWith('-clicked')) button.click()
          }
          return buttons.map((button) => button.textContent!)
        })
        for (const level of LEVELS) {
          expect(labels).toContain(`${level}-clicked`)
        }
        expect(labels.every((label) => label.endsWith('-clicked'))).toBe(true)
      }).toPass({ timeout: 30_000, intervals: [500] })
      expect(failed).toEqual([])
    }
  })

  test('does not panic or log errors while activating nested lazy imports', async () => {
    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).not.toContain('panicked')
    expect(cliOutput).not.toContain('⨯')
  })
})
