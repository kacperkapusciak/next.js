// Ported from test/e2e/app-dir/turbopack-rules-css-module-rename-as/turbopack-rules-css-module-rename-as.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// A `turbopack.rules['*.css']` loader rule with `as: '*.css'` also matches
// `*.module.css`. The rename must not turn CSS Modules into global CSS.
test.describe('turbopack-rules-css-module-rename-as', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/turbopack-rules-css-module-rename-as/turbopack-rules-css-module-rename-as.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should keep CSS Module class exports scoped', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())
    const classMap = JSON.parse($('#class-map').text())

    expect(classMap.someClass).toEqual(expect.stringContaining('someClass'))
    expect(classMap.someClass).not.toBe('someClass')
    expect($('#module').attr('class')).toBe(classMap.someClass)
  })

  test('should apply CSS Module and global styles', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(async () => {
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('#module')!).color)
      ).toBe('rgb(128, 0, 128)')
      expect(
        await browser.evaluate(() => getComputedStyle(document.querySelector('#global')!).color)
      ).toBe('rgb(0, 0, 255)')
    }).toPass({ timeout: 3000 })
  })
})
