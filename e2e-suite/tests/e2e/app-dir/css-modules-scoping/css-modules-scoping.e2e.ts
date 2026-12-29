// Ported from test/e2e/app-dir/css-modules-scoping/css-modules-scoping.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('css-modules-scoping', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/css-modules-scoping/css-modules-scoping.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not prefix grid areas', async ({ browser }) => {
    await openPage(browser, next, '/grid')

    // Check grid-area of header
    await expect
      .poll(
        () =>
          browser.evaluate(
            () => window.getComputedStyle(document.querySelector('#header')!).gridArea
          ),
        { timeout: 3_000 }
      )
      .toBe('header')

    // Check grid-area of sidebar
    await expect
      .poll(
        () =>
          browser.evaluate(
            () => window.getComputedStyle(document.querySelector('#sidebar')!).gridArea
          ),
        { timeout: 3_000 }
      )
      .toBe('sidebar')

    // Check grid-area of main
    await expect
      .poll(
        () =>
          browser.evaluate(
            () => window.getComputedStyle(document.querySelector('#main')!).gridArea
          ),
        { timeout: 3_000 }
      )
      .toBe('main')

    // Check grid-area of footer
    await expect
      .poll(
        () =>
          browser.evaluate(
            () => window.getComputedStyle(document.querySelector('#footer')!).gridArea
          ),
        { timeout: 3_000 }
      )
      .toBe('footer')
  })

  test('should prefix animation', async ({ browser }) => {
    await openPage(browser, next, '/animation')

    // Check animation-name
    await expect(async () => {
      const animationName = await browser.evaluate(
        () => window.getComputedStyle(document.querySelector('#animated')!).animationName
      )
      // Check if the animation name is not `example` exactly. If it's exactly `example` then it's not scoped.
      expect(animationName).not.toBe('example')
      // Check if the animation name has `example` anywhere in it
      expect(animationName).toContain('example')
    }).toPass({ timeout: 3_000 })
  })
})
