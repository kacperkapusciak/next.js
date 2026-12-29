// Ported from test/e2e/app-dir/router-stuck-dynamic-static-segment/router-stuck-dynamic-static-segment.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('router-stuck-dynamic-static-segment', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/router-stuck-dynamic-static-segment/router-stuck-dynamic-static-segment.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Checks that you can navigate from `/[slug]` where `slug` is `blog` to `/blog/[slug]` where `slug` is `a-post`.
  test('should allow navigation between dynamic parameter and static parameter of the same value', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await browser.locator('#to-blog').click()
    await browser.locator('#slug-page').waitFor({ timeout: 10_000 })
    await browser.locator('#to-blog-post').click()
    await browser.locator('#blog-post-page').waitFor({ timeout: 10_000 })
    await expect(browser.locator('h1').first()).toHaveText('Blog post a-post')
  })
})
