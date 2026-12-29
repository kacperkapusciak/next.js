// Ported from test/development/app-dir/devtools-position/top-right-position.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function getDevIndicatorPosition(browser: Browser) {
  // assert before evaluate() to prevent race condition
  await browser
    .locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
    .waitFor({ timeout: 5000 })

  return browser.evaluate(
    () =>
      [...document.querySelectorAll('nextjs-portal')]
        .find((portal) => portal.shadowRoot!.querySelector('[data-nextjs-toast]'))
        ?.shadowRoot!.querySelector('[data-nextjs-toast]')
        ?.getAttribute('style') || ''
  )
}

test.describe('devtools-position-top-right', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/devtools-position/top-right-position.test.ts',
    setup: {
      nextConfig: {
        devIndicators: {
          position: 'top-right',
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should devtools indicator position initially be top-right when configured', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const style = await getDevIndicatorPosition(browser)
    expect(style).toContain('top: 20px')
    expect(style).toContain('right: 20px')
  })
})
