// Ported from test/production/react-profiling-mode/react-profiling-mode.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const source = 'test/production/react-profiling-mode/react-profiling-mode.test.ts'

const profileResults = (browser: Browser) =>
  browser.evaluate<(string | number)[][] | null>('window.profileResults ?? null')

test.describe('React Profiling Mode', () => {
  test.describe('default is disabled', () => {
    const next = createNextApp({ source })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should not have used the react-dom profiling bundle', async ({ browser }) => {
      await openPage(browser, next, '/')
      const results = await profileResults(browser)

      expect(results).toBeFalsy()
    })
  })

  for (const { name, setup } of [
    { name: 'config setting', setup: { env: { TEST_REACT_PRODUCTION_PROFILING: 'true' } } },
    { name: 'CLI flag', setup: { buildArgs: ['--profile'] } },
  ]) {
    test.describe(`enabled with ${name}`, () => {
      const next = createNextApp({ source, setup })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should have used the react-dom profiling bundle for pages', async ({ browser }) => {
        await openPage(browser, next, '/')
        await expect(async () => {
          const results = await profileResults(browser)

          expect(results!.length).toBe(1)
          expect(results![0] && results![0][0]).toBe('hello')
        }).toPass({ timeout: 3_000 })
      })

      test('should have used the react-dom profiling bundle for client component', async ({
        browser,
      }) => {
        await openPage(browser, next, '/client')
        await expect(async () => {
          const results = await profileResults(browser)

          expect(results!.length).toBe(1)
          expect(results![0] && results![0][0]).toBe('hello-app-client')
        }).toPass({ timeout: 3_000 })
      })

      test('should have used the react-dom profiling bundle for server component', async ({
        browser,
      }) => {
        // Can't test react Profiler API in server components but make sure rendering works
        await openPage(browser, next, '/server')

        await expect(browser.locator('p').first()).toHaveText('hello app server', {
          timeout: 10_000,
        })
      })
    })
  }
})
