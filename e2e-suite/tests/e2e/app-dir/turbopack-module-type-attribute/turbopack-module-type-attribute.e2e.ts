// Ported from test/e2e/app-dir/turbopack-module-type-attribute/turbopack-module-type-attribute.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

async function render$(next: NextApp, pathname: string) {
  return cheerio.load(await (await fetch(next.url + pathname)).text())
}

// The `turbopackModuleType` import attribute is Turbopack-specific; the fixture
// can't be built with webpack.
test.describe('turbopack-module-type-attribute', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/turbopack-module-type-attribute/turbopack-module-type-attribute.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should import an SVG as a string with turbopackModuleType raw', async () => {
    const $ = await render$(next, '/')
    expect($('#raw-svg').text()).toContain('data-marker="module-type-svg-marker"')
  })

  test('should keep the built-in image handling for imports without the attribute', async () => {
    const $ = await render$(next, '/')
    expect(JSON.parse($('#image-svg').text())).toMatchObject({
      src: expect.stringContaining('.svg'),
      width: 24,
      height: 24,
    })
  })

  test('should import a file without a built-in rule with turbopackModuleType raw', async () => {
    const $ = await render$(next, '/')
    expect($('#raw-txt').text()).toBe('Hello from turbopackModuleType raw\n')
  })

  test('should import an SVG as a URL with turbopackModuleType asset next to a plain import', async () => {
    const $ = await render$(next, '/')
    const assetSvg = JSON.parse($('#asset-svg').text())
    expect(typeof assetSvg).toBe('string')
    expect(assetSvg).toContain('.svg')
  })

  test('should import a .css file with turbopackModuleType css next to a plain import', async ({
    browser,
  }) => {
    await openPage(browser, next, '/css-with-type')
    await browser.locator('#module-type-css').waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, '#module-type-css', 'color')).toBe('rgb(0, 128, 0)')
  })

  test('should override a configured type with turbopackModuleType', async () => {
    const $ = await render$(next, '/configured-raw')
    expect($('#configured-raw').text()).toContain("export default 'value from the parsed module'")
    expect($('#configured-raw-override').text()).toBe('value from the parsed module')
  })

  test('should use turbopackModuleType instead of the configured rule, even for the same type', async () => {
    const $ = await render$(next, '/configured-text')
    expect($('#configured-text').text()).toBe('Value is: replaced by the loader\n')
    expect($('#configured-text-with-type').text()).toBe('Value is: PLACEHOLDER\n')
  })

  test('should keep the turbopackLoader output separate from a plain import with turbopackModuleType', async () => {
    const $ = await render$(next, '/loader-and-type')
    expect($('#loader-and-type').text()).toBe('Value is: replaced by the loader')
    expect($('#loader-and-type-original').text()).toBe('Value is: PLACEHOLDER')
  })

  test('should keep the turbopackLoader output separate from a plain import and from other loader options', async () => {
    const $ = await render$(next, '/loader-options')
    expect($('#loader-first').text()).toBe('Value is: first')
    expect($('#loader-second').text()).toBe('Value is: second')
    expect($('#loader-original').text()).toBe('Value is: PLACEHOLDER')
  })

  test('should apply the configured loader rule for the new name with turbopackAs', async () => {
    const $ = await render$(next, '/as-rule')
    expect($('#as-rule').text()).toBe('Value is: replaced by the loader')
  })
})
