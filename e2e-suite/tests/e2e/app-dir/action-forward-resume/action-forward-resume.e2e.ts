// Ported from test/e2e/app-dir/action-forward-resume/action-forward-resume.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('forwarding an action from a PPR route', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/action-forward-resume/action-forward-resume.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('completes an action after navigating to a PPR page', async ({ browser }) => {
    expect((await fetch(next.url + '/b')).status).toBe(200)

    await openPage(browser, next, '/a')
    await browser.locator('#go-to-b').waitFor({ timeout: 10_000 })
    await browser.locator('#go-to-b').click()
    await browser.locator('#forward-action').waitFor({ timeout: 10_000 })
    expect(new URL(await browser.url()).pathname).toBe('/b')
    let actionResponseStatus: number | undefined
    livePage().on('response', (response) => {
      if (new URL(response.url()).pathname === '/b' && response.request().method() === 'POST') {
        actionResponseStatus = response.status()
      }
    })
    await browser.locator('#forward-action').click()

    await expect(async () => {
      expect(await browser.evaluate<string | null>('sessionStorage.getItem("action-status")')).toBe(
        'pong'
      )
      expect(actionResponseStatus).toBe(200)
    }).toPass({ timeout: 15_000 })
  })
})
