// Ported from test/e2e/next-image-new/loader-config-edge-runtime/loader-config-edge-runtime.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image Loader Config with Edge Runtime', () => {
  const next = createNextApp({
    source:
      'test/e2e/next-image-new/loader-config-edge-runtime/loader-config-edge-runtime.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should add "src" to img1 based on the loader config', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#img1')).toHaveAttribute('src', '/logo.png#w:828,q:50')
  })

  test('should add "srcset" to img1 based on the loader config', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#img1')).toHaveAttribute(
      'srcset',
      '/logo.png#w:640,q:50 1x, /logo.png#w:828,q:50 2x'
    )
  })

  test('should add "src" to img2 based on the loader prop', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#img2')).toHaveAttribute('src', '/logo.png?wid=640&qual=35')
  })

  test('should add "srcset" to img2 based on the loader prop', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#img2')).toHaveAttribute(
      'srcset',
      '/logo.png?wid=256&qual=35 1x, /logo.png?wid=640&qual=35 2x'
    )
  })
})
