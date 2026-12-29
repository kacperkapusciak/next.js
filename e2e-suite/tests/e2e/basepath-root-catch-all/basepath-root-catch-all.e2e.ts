// Ported from test/e2e/basepath-root-catch-all/basepath-root-catch-all.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('basepath root catch-all', () => {
  const next = createNextApp({
    source: 'test/e2e/basepath-root-catch-all/basepath-root-catch-all.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should use correct data URL for root catch-all', async ({ browser }) => {
    await openPage(browser, next, '/docs/hello')
    await browser.locator('#root-catchall-link').click()
    await browser.locator('#url').waitFor({ timeout: 10_000 })

    const dataUrl = (await browser.locator('#url').textContent())!
    const { pathname } = new URL(dataUrl, await browser.url())
    expect(pathname).toBe(`/_next/data/${await next.get<string>('buildId')}/root/catch-all.json`)
  })
})
