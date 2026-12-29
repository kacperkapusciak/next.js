// Ported from test/e2e/next-image-new/loader-config/loader-config.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Image Loader Config', () => {
  const next = createNextApp({
    source: 'test/e2e/next-image-new/loader-config/loader-config.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('component', () => {
    test('should work with loaderFile config', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('#img1')).toHaveAttribute('src', '/logo.png#w:828,q:50')
      await expect(browser.locator('#img1')).toHaveAttribute(
        'srcset',
        '/logo.png#w:640,q:50 1x, /logo.png#w:828,q:50 2x'
      )
    })

    test('should work with loader prop', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('#img2')).toHaveAttribute('src', '/logo.png?wid=640&qual=35')
      await expect(browser.locator('#img2')).toHaveAttribute(
        'srcset',
        '/logo.png?wid=256&qual=35 1x, /logo.png?wid=640&qual=35 2x'
      )
    })
  })

  test.describe('getImageProps', () => {
    test('should work with loaderFile config', async ({ browser }) => {
      await openPage(browser, next, '/get-img-props')
      await expect(browser.locator('#img1')).toHaveAttribute('src', '/logo.png#w:828,q:50')
      await expect(browser.locator('#img1')).toHaveAttribute(
        'srcset',
        '/logo.png#w:640,q:50 1x, /logo.png#w:828,q:50 2x'
      )
    })

    test('should work with loader prop', async ({ browser }) => {
      await openPage(browser, next, '/get-img-props')
      await expect(browser.locator('#img2')).toHaveAttribute('src', '/logo.png?wid=640&qual=35')
      await expect(browser.locator('#img2')).toHaveAttribute(
        'srcset',
        '/logo.png?wid=256&qual=35 1x, /logo.png?wid=640&qual=35 2x'
      )
    })
  })
})
