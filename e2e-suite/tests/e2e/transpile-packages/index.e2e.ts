// Ported from test/e2e/transpile-packages/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('transpile packages', () => {
  const next = createNextApp({
    source: 'test/e2e/transpile-packages/index.test.ts',
    setup: {
      files: fileRef('npm'),
      dependencies: {
        sass: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // TODO: This test is failing in Turbopack
  test.skip('should handle optional peer dependencies', async ({ browser }) => {
    await openPage(browser, next, '/peer-deps')

    await expect(browser.locator('h1')).toHaveText('world')
  })

  test.describe('css', () => {
    test('should handle global css imports inside transpiled modules', async ({ browser }) => {
      await openPage(browser, next, '/global-css')

      expect(
        await browser.evaluate(
          `window.getComputedStyle(document.querySelector('body')).backgroundColor`
        )
      ).toBe('rgb(0, 0, 255)')
    })

    test('should handle global scss imports inside transpiled modules', async ({ browser }) => {
      await openPage(browser, next, '/global-scss')

      expect(
        await browser.evaluate(
          `window.getComputedStyle(document.querySelector('body')).backgroundColor`
        )
      ).toBe('rgb(0, 0, 255)')
    })

    test('should handle css modules imports inside transpiled modules', async ({ browser }) => {
      await openPage(browser, next, '/css-modules')

      expect(
        await browser.evaluate(
          `window.getComputedStyle(document.querySelector('h1')).backgroundColor`
        )
      ).toBe('rgb(0, 0, 255)')
    })

    test('should handle scss modules imports inside transpiled modules', async ({ browser }) => {
      await openPage(browser, next, '/scss-modules')

      expect(
        await browser.evaluate(
          `window.getComputedStyle(document.querySelector('h1')).backgroundColor`
        )
      ).toBe('rgb(0, 0, 255)')
    })
  })

  test.describe('optional deps', () => {
    test('should not throw an error when optional deps are not installed', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain(
        "Module not found: Error: Can't resolve 'foo'"
      )
    })

    test('should hide dynammic module dependency errors from node_modules', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain(
        'Critical dependency: the request of a dependency is an expression'
      )
    })
  })
})
