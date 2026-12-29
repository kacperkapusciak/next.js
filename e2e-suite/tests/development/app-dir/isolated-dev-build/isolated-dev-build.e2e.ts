// Ported from test/development/app-dir/isolated-dev-build/isolated-dev-build.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('isolated-dev-build', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/isolated-dev-build/isolated-dev-build.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should create dev artifacts in .next/dev/ directory', async () => {
    await expect(async () => {
      expect(await next.call('hasFile', '.next/dev')).toBe(true)
      expect(await next.call('hasFile', '.next/server')).toBe(false)
    }).toPass({ timeout: 3_000 })
  })

  test('should work with HMR', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('p').first()).toHaveText('hello world')

    await next.patchFile('app/page.tsx', (content) => {
      return content!.replace('hello world', 'hello updated world')
    })

    await expect(browser.locator('p').first()).toHaveText('hello updated world', {
      timeout: 3_000,
    })
  })
})
