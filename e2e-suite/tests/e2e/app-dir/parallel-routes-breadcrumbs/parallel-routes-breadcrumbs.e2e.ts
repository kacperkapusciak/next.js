// Ported from test/e2e/app-dir/parallel-routes-breadcrumbs/parallel-routes-breadcrumbs.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-breadcrumbs', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-routes-breadcrumbs/parallel-routes-breadcrumbs.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should provide an unmatched catch-all route with params', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator("[href='/artist1']").click()

    // The layout's `#slot` wraps the page's own `#slot`.
    const slot = browser.locator('#slot').first()
    await slot.waitFor()

    // verify page is rendering the params
    await expect(browser.locator('h2').first()).toHaveText('Artist: artist1')

    // verify slot is rendering the params
    await expect(slot).toContainText('Artist: artist1')
    await expect(slot).toContainText('Album: Select an album')
    await expect(slot).toContainText('Track: Select a track')

    await browser.locator("[href='/artist1/album2']").click()

    // verify page is rendering the params
    await expect(browser.locator('h2').first()).toHaveText('Album: album2', { timeout: 3000 })

    // verify slot is rendering the params
    await expect(slot).toContainText('Artist: artist1')
    await expect(slot).toContainText('Album: album2')
    await expect(slot).toContainText('Track: Select a track')

    await browser.locator("[href='/artist1/album2/track3']").click()

    // verify page is rendering the params
    await expect(browser.locator('h2').first()).toHaveText('Track: track3', { timeout: 3000 })

    // verify slot is rendering the params
    await expect(slot).toContainText('Artist: artist1')
    await expect(slot).toContainText('Album: album2')
    await expect(slot).toContainText('Track: track3')
  })

  test('should render the breadcrumbs correctly with the non-dynamic route segments', async ({
    browser,
  }) => {
    await openPage(browser, next, '/foo/en/bar')
    // The layout's `#slot` wraps the page's own `#slot`.
    const slot = browser.locator('#slot').first()
    await slot.waitFor()

    await expect(browser.locator('h1').first()).toHaveText('Parallel Route!')
    await expect(browser.locator('h2').first()).toHaveText('/foo/[lang]/bar Page!')

    // verify slot is rendering the params
    await expect(slot).toContainText('Artist: foo')
    await expect(slot).toContainText('Album: en')
    await expect(slot).toContainText('Track: bar')
  })

  test('should render the breadcrumbs correctly with catchall route segments', async ({
    browser,
  }) => {
    await openPage(browser, next, '/fizz/a/b')
    // The layout's `#slot` wraps the page's own `#slot`.
    const slot = browser.locator('#slot').first()
    await slot.waitFor()

    await expect(browser.locator('h1').first()).toHaveText('Parallel Route!')
    await expect(browser.locator('h2').first()).toHaveText('/fizz/[...buzz] Page!')

    // verify slot is rendering the params
    await expect(slot).toContainText('Artist: fizz')
    await expect(slot).toContainText('Album: a')
    await expect(slot).toContainText('Track: b')
  })

  test('should render the breadcrumbs correctly with optional catchall route segments', async ({
    browser,
  }) => {
    await openPage(browser, next, '/buzz/a/b')
    // The layout's `#slot` wraps the page's own `#slot`.
    const slot = browser.locator('#slot').first()
    await slot.waitFor()

    await expect(browser.locator('h1').first()).toHaveText('Parallel Route!')
    await expect(browser.locator('h2').first()).toHaveText('/buzz/[[...fizz]] Page!')

    // verify slot is rendering the params
    await expect(slot).toContainText('Artist: buzz')
    await expect(slot).toContainText('Album: a')
    await expect(slot).toContainText('Track: b')
  })
})
