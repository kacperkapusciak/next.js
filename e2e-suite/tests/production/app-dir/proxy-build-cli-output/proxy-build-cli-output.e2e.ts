// Ported from test/production/app-dir/proxy-build-cli-output/proxy-build-cli-output.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('proxy-build-cli-output', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/proxy-build-cli-output/proxy-build-cli-output.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should print proxy in the build CLI output', async ({ browser }) => {
    expect(await next.get('cliOutput')).toContain('ƒ Proxy (Middleware)')

    await openPage(browser, next, '/foo')
    await browser.locator('p').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('p').first()).toHaveText('hello world')
  })
})
