// Ported from test/e2e/app-dir/refresh/refresh.test.ts
// Sandbox: fresh
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// We do not have access to runtime logs when deployed
test.describe('app-dir refresh', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/refresh/refresh.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const expectRefreshErrorInOutput = () =>
    expect
      .poll(() => next.cliOutput, { timeout: 3_000 })
      .toContain('refresh can only be called from within a Server Action')

  test('should refresh client cache when refresh() is called in a server action', async ({
    browser,
  }) => {
    await openPage(browser, next, '/refresh')

    const serverTimestamp = browser.locator('#server-timestamp')
    await serverTimestamp.waitFor({ timeout: 5_000 })
    const initialServerTimestamp = await serverTimestamp.textContent()

    expect(initialServerTimestamp).toBeTruthy()

    await setTimeout(100)

    await browser.locator('#refresh-button').click()

    await expect(async () => {
      const newServerTimestamp = await serverTimestamp.textContent()
      expect(newServerTimestamp).not.toBe(initialServerTimestamp)
      expect(Number(newServerTimestamp)).toBeGreaterThan(Number(initialServerTimestamp))
    }).toPass({ timeout: 3_000 })
  })

  test('should throw an error when refresh() is called during page render', async ({ browser }) => {
    await openPage(browser, next, '/refresh-invalid-render')

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      const description = await overlay(browser).getRedboxDescription()
      expect(description).toContain('refresh can only be called from within a Server Action')
    } else {
      await expectRefreshErrorInOutput()
    }
  })

  test('should throw an error when refresh() is called in a route handler', async () => {
    const res = await fetch(next.url + '/refresh-invalid-route')
    expect(res.status).toBe(500)

    await expectRefreshErrorInOutput()
  })

  test('should throw an error when refresh() is called in unstable_cache', async ({ browser }) => {
    await openPage(browser, next, '/refresh-invalid-cache')

    if (isNextDev) {
      await overlay(browser).waitForRedbox()
      const description = await overlay(browser).getRedboxDescription()
      expect(description).toContain('refresh can only be called from within a Server Action')
    } else {
      await expectRefreshErrorInOutput()
    }
  })

  test('should let you read your write after a redirect and refresh', async ({ browser }) => {
    await openPage(browser, next, '/redirect-and-refresh')

    const todoEntries = browser.locator('#todo-entries')
    await todoEntries.waitFor({ timeout: 5_000 })
    await expect(todoEntries).toHaveText('No entries')

    await browser.locator('#todo-input').fill('foo')

    await browser.locator('#add-button').click()

    await expect(todoEntries).toContainText('foo', { timeout: 3_000 })

    expect(await browser.evaluate(() => !!document.querySelector('#foo-page'))).toBe(true)
    expect(await browser.url()).toContain('/redirect-and-refresh/foo')
  })
})
