// Ported from test/e2e/app-dir/revalidate-dynamic/revalidate-dynamic.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('app-dir revalidate-dynamic', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/revalidate-dynamic/revalidate-dynamic.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextStart) {
    test('should correctly mark a route handler that uses revalidateTag as dynamic', async () => {
      const cliOutput = await next.get<string>('cliOutput')
      expect(cliOutput).toContain('ƒ /api/revalidate-path')
      expect(cliOutput).toContain('ƒ /api/revalidate-tag')
    })
  }

  test.each(['/api/revalidate-path', '/api/revalidate-tag'])(
    'should revalidate the data with %s',
    async (path, { browser }) => {
      await openPage(browser, next, '/')
      const dataValue = browser.locator('#data-value')
      await dataValue.waitFor({ timeout: 5_000 })
      const randomNumber = await dataValue.textContent()
      await browser.reload()
      await dataValue.waitFor({ timeout: 5_000 })
      const randomNumber2 = await dataValue.textContent()

      expect(randomNumber).toEqual(randomNumber2)

      const revalidateRes = await fetch(next.url + path)
      expect((await revalidateRes.json()).revalidated).toBe(true)

      await browser.reload()

      await dataValue.waitFor({ timeout: 5_000 })
      const randomNumber3 = await dataValue.textContent()
      expect(randomNumber).not.toEqual(randomNumber3)
    }
  )
})
