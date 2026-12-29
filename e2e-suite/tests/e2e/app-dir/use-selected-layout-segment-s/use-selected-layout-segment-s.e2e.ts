// Ported from test/e2e/app-dir/use-selected-layout-segment-s/use-selected-layout-segment-s.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('useSelectedLayoutSegment(s)', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-selected-layout-segment-s/use-selected-layout-segment-s.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.beforeEach(async ({ browser }) => {
    await openPage(browser, next, '/segment-name/value1/segment-name2/value2/value3/value4')
  })

  test('should return correct values for root layout', async ({ browser }) => {
    await expect(browser.locator('#root > .segments')).toHaveText(
      '["segment-name","value1","segment-name2","value2","value3/value4"]'
    )

    await expect(browser.locator('#root > .segment')).toHaveText('"segment-name"')
  })

  test('should return correct values in layout before static segment', async ({ browser }) => {
    await expect(browser.locator('#before-static > .segments')).toHaveText(
      '["segment-name2","value2","value3/value4"]'
    )

    await expect(browser.locator('#before-static > .segment')).toHaveText('"segment-name2"')
  })

  test('should return correct values in layout before param segment', async ({ browser }) => {
    await expect(browser.locator('#before-param > .segments')).toHaveText(
      '["value2","value3/value4"]'
    )

    await expect(browser.locator('#before-param > .segment')).toHaveText('"value2"')
  })

  test('should return correct values in layout before catchall segment', async ({ browser }) => {
    await expect(browser.locator('#before-catchall > .segments')).toHaveText('["value3/value4"]')

    await expect(browser.locator('#before-catchall > .segment')).toHaveText('"value3/value4"')
  })

  test('should return correct values in layout after last segment', async ({ browser }) => {
    await expect(browser.locator('#final > .segments')).toHaveText('[]')

    await expect(browser.locator('#final > .segment')).toHaveText('null')
  })

  test('should correctly update when changing static segment', async ({ browser }) => {
    await browser.locator('#change-static').click()

    await expect
      .poll(() => browser.evaluate('window.location.pathname'), { timeout: 30_000 })
      .toBe('/segment-name/param1/different-segment')

    await expect(browser.locator('#root > .segments')).toHaveText(
      '["segment-name","param1","different-segment"]'
    )

    await expect(browser.locator('#before-static > .segments')).toHaveText('["different-segment"]')

    await expect(browser.locator('#before-static > .segment')).toHaveText('"different-segment"')
  })

  test('should correctly update when changing param segment', async ({ browser }) => {
    await browser.locator('#change-param').click()

    await expect
      .poll(() => browser.evaluate('window.location.pathname'), { timeout: 30_000 })
      .toBe('/segment-name/param1/segment-name2/different-value/value3/value4')

    await expect(browser.locator('#root > .segments')).toHaveText(
      '["segment-name","param1","segment-name2","different-value","value3/value4"]'
    )

    await expect(browser.locator('#before-param > .segments')).toHaveText(
      '["different-value","value3/value4"]'
    )

    await expect(browser.locator('#before-param > .segment')).toHaveText('"different-value"')
  })

  test('should correctly update when changing catchall segment', async ({ browser }) => {
    await browser.locator('#change-catchall').click()

    await expect
      .poll(() => browser.evaluate('window.location.pathname'), { timeout: 30_000 })
      .toBe('/segment-name/param1/segment-name2/value2/different/random/paths')

    await expect(browser.locator('#root > .segments')).toHaveText(
      '["segment-name","param1","segment-name2","value2","different/random/paths"]'
    )

    await expect(browser.locator('#before-catchall > .segments')).toHaveText(
      '["different/random/paths"]'
    )

    await expect(browser.locator('#before-catchall > .segment')).toHaveText(
      '"different/random/paths"'
    )
  })
})
