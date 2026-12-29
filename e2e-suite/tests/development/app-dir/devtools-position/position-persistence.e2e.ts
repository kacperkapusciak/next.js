// Ported from test/development/app-dir/devtools-position/position-persistence.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function getDevIndicatorPosition(browser: Browser) {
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

test.describe('devtools-position-persistence', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/devtools-position/position-persistence.test.ts',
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

  test('should maintain devtools indicator position after navigation', async ({ browser }) => {
    await openPage(browser, next, '/')

    let style = await getDevIndicatorPosition(browser)

    expect(style).toContain('top: 20px')
    expect(style).toContain('right: 20px')

    // Navigate and check devtools indicator position is maintained
    await browser.reload()
    await waitForIdleNetwork()

    style = await getDevIndicatorPosition(browser)

    expect(style).toContain('top: 20px')
    expect(style).toContain('right: 20px')
  })
})
