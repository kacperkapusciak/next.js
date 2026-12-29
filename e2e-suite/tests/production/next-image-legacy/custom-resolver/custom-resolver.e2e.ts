// Ported from test/production/next-image-legacy/custom-resolver/custom-resolver.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Custom Resolver Tests', () => {
  const next = createNextApp({
    source: 'test/production/next-image-legacy/custom-resolver/custom-resolver.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function runTests() {
    test('Should use a custom resolver for image URL', async ({ browser }) => {
      await browser.locator('#basic-image').waitFor()
      await expect(browser.locator('#basic-image')).toHaveAttribute(
        'src',
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?w~~1024,q~~60'
      )
    })
    test('should add a srcset based on the custom resolver', async ({ browser }) => {
      await browser.locator('#basic-image').waitFor()
      await expect(browser.locator('#basic-image')).toHaveAttribute(
        'srcset',
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?w~~480,q~~60 1x, https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg?w~~1024,q~~60 2x'
      )
    })
    test('should support the unoptimized attribute', async ({ browser }) => {
      await browser.locator('#unoptimized-image').waitFor()
      await expect(browser.locator('#unoptimized-image')).toHaveAttribute(
        'src',
        'https://next-data-api-endpoint.vercel.app/next-image-legacy/foo.jpg'
      )
    })
  }

  // The source opens each page once per group. Here every test starts in a
  // fresh browser context, so the page is opened before each test.
  test.describe('SSR Custom Loader Tests', () => {
    test.beforeEach(({ browser }) => openPage(browser, next, '/'))
    runTests()
  })

  test.describe('Client-side Custom Loader Tests', () => {
    test.beforeEach(({ browser }) => openPage(browser, next, '/client-side'))
    runTests()
  })
})
