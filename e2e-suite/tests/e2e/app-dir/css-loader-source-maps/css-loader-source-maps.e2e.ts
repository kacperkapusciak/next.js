// Ported from test/e2e/app-dir/css-loader-source-maps/css-loader-source-maps.test.ts
import { SourceMap } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

test.describe('css-loader-source-maps', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/css-loader-source-maps/css-loader-source-maps.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function sourceUrl(filename: string) {
    if (isTurbopack) {
      return isNextDev
        ? pathToFileURL(path.join(next.testDir, filename)).href
        : `turbopack:///[project]/${filename}`
    }
    return isNextDev ? `webpack:///${filename}` : `webpack://_N_E/${filename}`
  }

  async function stylesheet(id: string) {
    const $ = cheerio.load(await (await fetch(next.url + '/')).text())
    const className = $(`#${id}`).attr('class')
    expect(className).toBeDefined()
    const selector = `.${className}`
    const stylesheets = $('link[rel="stylesheet"]')
      .toArray()
      .map((element) => $(element).attr('href')!)

    for (const href of stylesheets) {
      const response = await fetch(new URL(href, next.url))
      expect(response.status).toBe(200)
      const css = await response.text()
      const offset = css.indexOf(selector)
      if (offset === -1) continue

      const mapUrl = css.match(/\/\*#\s*sourceMappingURL=(.*?)\s*\*\//)?.[1]
      expect(mapUrl).toBeDefined()
      return { css, offset, mapUrl: mapUrl!, href }
    }
    throw new Error(`No stylesheet contained ${selector}`)
  }

  async function originalLocation(id: string) {
    const { css, offset, mapUrl, href } = await stylesheet(id)
    const map = mapUrl.startsWith('data:')
      ? JSON.parse(Buffer.from(mapUrl.split(',')[1], 'base64').toString())
      : await fetch(new URL(mapUrl, new URL(href, next.url))).then(async (result) => {
          expect(result.status).toBe(200)
          return result.json()
        })
    const before = css.slice(0, offset).split('\n')
    const entry = new SourceMap(map).findEntry(before.length - 1, before[before.length - 1].length)
    if (!('originalSource' in entry)) throw new Error(`No source map entry for #${id}`)
    return {
      source: entry.originalSource?.replace(/\\/g, '/'),
      line: entry.originalLine + 1,
    }
  }

  test('applies the generated and plain styles in the browser', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#box').waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, '#box', 'color')).toBe('rgb(255, 0, 0)')
    await browser.locator('#imported').waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, '#imported', 'color')).toBe('rgb(10, 20, 30)')
    await browser.locator('#plain').waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, '#plain', 'color')).toBe('rgb(30, 20, 10)')
  })

  // Vercel forbids public source-map requests; other hosts can serve the maps.
  test.describe('served source maps', { skip: forceGate('!vercel') }, () => {
    test('maps loader-generated CSS to the original declaration', async () => {
      expect(await originalLocation('box')).toEqual({
        source: sourceUrl('theme.module.less'),
        line: 2,
      })
    })

    test('preserves imported source provenance', async () => {
      expect(await originalLocation('imported')).toEqual({
        source: sourceUrl('tokens.less'),
        line: 2,
      })
    })

    test('maps plain CSS to its original declaration', async () => {
      expect(await originalLocation('plain')).toEqual({
        source: sourceUrl('plain.module.css'),
        line: 5,
      })
    })
  })

  test('does not expose source maps on Vercel', { skip: forceGate('vercel') }, async () => {
    for (const id of ['box', 'imported', 'plain']) {
      const { mapUrl, href } = await stylesheet(id)
      expect(mapUrl).not.toMatch(/^data:/)
      const response = await fetch(new URL(mapUrl, new URL(href, next.url)))
      expect(response.status).toBe(403)
    }
  })
})
