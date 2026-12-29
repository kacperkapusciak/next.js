// Ported from test/production/next-link-legacybehavior-ref-merging/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// NOTE: this test is checking for a bug in prefetching code,
// so we only enable it in production

test.describe('Link with legacyBehavior - handles buggy userspace ref merging', () => {
  const next = createNextApp({
    source: 'test/production/next-link-legacybehavior-ref-merging/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does not crash when Link unmounts', async ({ browser }) => {
    const hasTestLink = () =>
      browser.evaluate(() => !!document.querySelector('#test-link'))

    await openPage(browser, next, '/')
    await expect(browser.locator('h1').first()).toHaveText('Home')
    expect(await hasTestLink()).toBe(true)

    // hide the link, unmounting it
    await browser.locator('button').first().click()
    expect(await hasTestLink()).toBe(false)

    // shouldn't cause a crash
    await expect(browser.locator('h1').first()).toHaveText('Home')
    expect(await browser.locator('body').textContent()).not.toContain(
      'Application error: a client-side exception has occurred'
    )
  })
})
