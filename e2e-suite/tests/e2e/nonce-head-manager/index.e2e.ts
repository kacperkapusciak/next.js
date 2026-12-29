// Ported from test/e2e/nonce-head-manager/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('nonce head manager', () => {
  const next = createNextApp({
    source: 'test/e2e/nonce-head-manager/index.test.ts',
    setup: {
      files: {
        pages: fileRef('app/pages'),
        public: fileRef('app/public'),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function runTests(browser: Browser, url: string) {
    const checkScriptExecutionIds = (expected: string) =>
      expect
        .poll(() => browser.evaluate<string>(`JSON.stringify(window.scriptExecutionIds)`), {
          timeout: 30_000,
        })
        .toBe(expected)

    await openPage(browser, next, url)
    await checkScriptExecutionIds('["src-1.js"]')

    await browser.locator('#force-rerender').click()
    await expect
      .poll(() => browser.evaluate<string>(`document.getElementById('h1').textContent`), {
        timeout: 30_000,
      })
      .toBe('Count 1')
    await checkScriptExecutionIds('["src-1.js"]')

    await browser.locator('#change-script').click()
    await checkScriptExecutionIds('["src-1.js","src-2.js"]')

    await browser.locator('#change-script').click()
    await checkScriptExecutionIds('["src-1.js","src-2.js","src-1.js"]')
  }

  test('should not re-execute the script when re-rendering', async ({ browser }) => {
    await runTests(browser, '/')
  })

  test('should not re-execute the script when re-rendering with CSP header', async ({
    browser,
  }) => {
    await runTests(browser, '/csp')
  })
})
