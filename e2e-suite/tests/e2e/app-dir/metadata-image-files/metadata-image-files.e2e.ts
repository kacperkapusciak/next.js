// Ported from test/e2e/app-dir/metadata-image-files/metadata-image-files.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - metadata image files', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/metadata-image-files/metadata-image-files.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle imported metadata images', async ({ browser }) => {
    await openPage(browser, next, '/')
    const images = await browser.locator('img').all()
    expect(images.length).toBe(5)

    for (const image of images) {
      const src = (await image.getAttribute('src')) ?? ''
      expect(src).not.toContain('undefined')
    }
  })
})
