// Ported from test/production/remove-unused-imports/remove-unused-imports.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('remove-unused-imports', () => {
  const next = createNextApp({
    source: 'test/production/remove-unused-imports/remove-unused-imports.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should remove unused imports', async ({ browser }) => {
    await openPage(browser, next, '/')
    const scripts = await browser.evaluate(() =>
      [...document.querySelectorAll('script[src]')].map((el) => el.getAttribute('src') || '')
    )

    expect(
      (
        await Promise.all(
          scripts.map(async (src) => {
            const res = await fetch(new URL(src, next.url))
            const code = await res.text()
            if (code.includes('This is a big library.')) {
              return src
            }
            return false
          })
        )
      ).filter((item) => item)
    ).toEqual([])
  })
})
