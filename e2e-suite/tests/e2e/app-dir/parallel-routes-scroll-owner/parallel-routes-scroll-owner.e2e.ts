// Ported from test/e2e/app-dir/parallel-routes-scroll-owner/parallel-routes-scroll-owner.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const waitForTwoFrames = (browser: Browser) =>
  browser.evaluate(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))'
  )

test.describe('parallel-routes-empty-fragment-scroll', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-routes-scroll-owner/parallel-routes-scroll-owner.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('preserves scroll when an empty intercepted modal is the only changed slot', async ({
    browser,
  }) => {
    await openPage(browser, next, '/modal')

    await browser.evaluate('window.scrollTo(0, 1200)')
    const initialScroll = await browser.evaluate<number>('window.scrollY')
    expect(initialScroll).toBeGreaterThan(0)

    await browser.locator('#open-empty-modal').click()
    await expect(browser).toHaveURL(`${next.url}/modal/open`, { timeout: 3000 })

    await waitForTwoFrames(browser)
    expect(await browser.evaluate('window.scrollY')).toBe(initialScroll)
  })

  test('does not blur focus when the empty slot cannot handle scroll', async ({ browser }) => {
    await openPage(browser, next, '/modal')

    await browser.evaluate(() => {
      window.scrollTo(0, 1200)
      document.getElementById('focus-target')!.focus({ preventScroll: true })
      document.getElementById('open-empty-modal')!.click()
      return null
    })
    await expect(browser).toHaveURL(`${next.url}/modal/open`, { timeout: 3000 })

    await waitForTwoFrames(browser)
    expect(await browser.evaluate('document.activeElement.id')).toBe('focus-target')
  })

  test('consumes a missing hash without scrolling or blurring', async ({ browser }) => {
    await openPage(browser, next, '/modal')

    const initialScroll = await browser.evaluate(() => {
      window.scrollTo(0, 1200)
      document.getElementById('focus-target')!.focus({ preventScroll: true })
      document.getElementById('open-modal-missing-hash')!.click()
      return window.scrollY
    })
    await expect(browser).toHaveURL(`${next.url}/modal/visible#missing-target`, { timeout: 3000 })
    await expect(browser.locator('#visible-modal')).toHaveText('Visible modal', { timeout: 3000 })

    await waitForTwoFrames(browser)
    expect(await browser.evaluate('window.scrollY')).toBe(initialScroll)
    expect(await browser.evaluate('document.activeElement.id')).toBe('focus-target')
  })

  test('scrolls to a real hash target', async ({ browser }) => {
    await openPage(browser, next, '/modal')

    await browser.locator('#open-empty-modal-real-hash').click()
    await expect(browser).toHaveURL(`${next.url}/modal/open#hash-target`, { timeout: 3000 })

    await expect
      .poll(
        async () => {
          const targetTop = await browser.evaluate<number>(
            "document.getElementById('hash-target').getBoundingClientRect().top"
          )
          return Math.abs(targetTop)
        },
        { timeout: 3000 }
      )
      .toBeLessThan(1)
  })
})
