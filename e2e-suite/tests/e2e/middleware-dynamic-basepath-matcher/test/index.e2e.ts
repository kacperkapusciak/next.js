// Ported from test/e2e/middleware-dynamic-basepath-matcher/test/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Middleware custom matchers basePath', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-dynamic-basepath-matcher/test/index.test.ts',
    setup: {
      files: fileRef('../app'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // FIXME
  // See https://linear.app/vercel/issue/EC-170/middleware-rewrite-of-nextjs-with-basepath-does-not-work-on-vercel
  test('should match', { skip: forceGate('!deploy') }, async () => {
    for (const path of [
      '/base/default',
      `/base/_next/data/${await next.get('buildId')}/default.json`,
    ]) {
      const res = await fetch(next.url + path)
      expect(res.status).toBe(200)
      expect(res.headers.get('x-from-middleware')).toBeDefined()
    }
  })

  // The source gives both rows one title, which e2e refuses.
  test.each(['/default', '/invalid/base/default'])('should not match %s', async (path) => {
    const res = await fetch(next.url + path)
    expect(res.status).toBe(404)
  })

  // FIXME:
  // See https://linear.app/vercel/issue/EC-160/header-value-set-on-middleware-is-not-propagated-on-client-request-of
  test('should match query path', { skip: forceGate('!deploy') }, async ({ browser }) => {
    await openPage(browser, next, '/base/random')
    await expect(browser.locator('#router-path')).toHaveText('random', { timeout: 30_000 })
    await browser.locator('#linkelement').click()
    await expect(browser.locator('#router-path')).toHaveText('another-page', { timeout: 30_000 })
  })
})
