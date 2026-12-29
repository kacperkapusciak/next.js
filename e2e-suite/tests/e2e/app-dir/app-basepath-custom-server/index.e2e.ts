// Ported from test/e2e/app-dir/app-basepath-custom-server/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef, regExp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// These tests start a custom Next.js server (server.js),
// which is not supported in deploy mode.
test.describe('custom-app-server-action-redirect', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-basepath-custom-server/index.test.ts',
    setup: {
      files: fileRef('custom-server'),
      startCommand: 'node server.js',
      serverReadyPattern: regExp(/Next mode: (production|development)/),
      dependencies: {
        'get-port': '5.1.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('redirects with basepath properly when server action handler uses `redirect`', async ({
    browser,
  }) => {
    await openPage(browser, next, '/base')
    const count = browser.locator('#current-count').first()

    // Increase count to track if the page reloaded
    const increaseCount = browser.locator('#increase-count').first()
    await increaseCount.waitFor({ timeout: 5_000 })
    await increaseCount.click()
    await increaseCount.click()
    await count.waitFor({ timeout: 5_000 })
    await expect(count).toHaveText('Count: 2', { timeout: 3_000 })

    const submit = browser.locator('#submit-server-action-redirect').first()
    await submit.waitFor({ timeout: 5_000 })
    await submit.click()

    const another = browser.locator('#another').first()
    await another.waitFor({ timeout: 10_000 })
    await expect(another).toHaveText('Another Page')
    expect(await browser.url()).toBe(`http://localhost:${await next.get('appPort')}/base/another`)

    // Count should still be 2 as the browser should not have reloaded the page.
    await count.waitFor({ timeout: 5_000 })
    expect(await count.textContent()).toBe('Count: 2')
  })

  test('redirects with proper cookies set from both redirect response and post respose', async ({
    browser,
  }) => {
    await openPage(browser, next, '/base')

    const submit = browser.locator('#submit-server-action-redirect').first()
    await submit.waitFor({ timeout: 5_000 })
    await submit.click()

    const another = browser.locator('#another').first()
    await another.waitFor({ timeout: 10_000 })
    await expect(another).toHaveText('Another Page')
    expect(await browser.url()).toBe(`http://localhost:${await next.get('appPort')}/base/another`)
    await expect
      .poll(() => browser.evaluate(() => document.cookie), { timeout: 30_000 })
      .toMatch(/custom-server-test-cookie/)
    await expect
      .poll(() => browser.evaluate(() => document.cookie), { timeout: 30_000 })
      .toMatch(/custom-server-action-test-cookie/)
  })
})
