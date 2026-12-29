// Ported from test/e2e/css-isolated-content-type/css-isolated-content-type.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { computedCss } from '../../../support/page.ts'

// `text/css+isolated` is a Turbopack content type for CSS that is already scoped by its
// producer: it is not renamed (unlike `text/css+module`), but it is chunked like a CSS Module,
// i.e. it may be merged with stylesheets that are loaded by other pages.
//
// Each variant directory contains the same three pages. Every stylesheet is loaded by a
// different set of pages, so global CSS can't be merged into shared chunks:
//   s1: a        s2: a, b        s3: a, c        s4: b, c
test.describe('css-isolated-content-type', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source: 'test/e2e/css-isolated-content-type/css-isolated-content-type.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const variants = [
    { variant: 'isolated', prefix: 'iso', base: 10, isolated: true },
    { variant: 'global', prefix: 'glob', base: 20, isolated: false },
    // Only the exact content type opts in.
    { variant: 'near-miss', prefix: 'near', base: 30, isolated: false },
  ]
  const pages = { a: [1, 2, 3], b: [2, 4], c: [3, 4] }

  const load = async (pathname: string) =>
    cheerio.load(await (await fetch(next.url + pathname)).text())

  async function getStylesheets(pathname: string) {
    const $ = await load(pathname)
    const hrefs = $('link[rel="stylesheet"]')
      .toArray()
      .map((el) => $(el).attr('href'))
      .filter((href): href is string => !!href && href.includes('.css'))
    return Promise.all(
      hrefs.map(async (href) => {
        const res = await fetch(next.url + href)
        expect(res.status).toBe(200)
        return res.text()
      })
    )
  }

  for (const { variant, prefix, base, isolated } of variants) {
    test.describe(variant, () => {
      for (const [page, sheets] of Object.entries(pages)) {
        test(`applies the styles on page ${page}`, async ({ browser }) => {
          await openPage(browser, next, `/${variant}/${page}`)
          for (const s of sheets) {
            await browser.locator(`#s${s}`).waitFor({ timeout: 5_000 })
            await expect
              .poll(() => computedCss(browser, `#s${s}`, 'color'), { timeout: 3_000 })
              .toBe(`rgb(${base}, ${s}, 0)`)
          }
        })
      }

      // CSS is only emitted as linked stylesheets and grouped into shared chunks in production
      // builds.
      if (!isNextDev) {
        test('keeps class names unchanged', async () => {
          const css = (await getStylesheets(`/${variant}/a`)).join('\n')
          for (const s of pages.a) {
            expect(css).toContain(`.${prefix}_s${s}_7f3a{`)
          }
        })

        test(
          isolated
            ? 'merges stylesheets that are loaded by different pages'
            : 'does not merge stylesheets that are loaded by different pages',
          async () => {
            const stylesheets = await getStylesheets(`/${variant}/a`)
            const containing = (s: number) =>
              stylesheets.findIndex((css) => css.includes(`.${prefix}_s${s}_7f3a{`))
            const indices = new Set(pages.a.map(containing))
            expect(indices.has(-1)).toBe(false)
            if (isolated) {
              expect(indices.size).toBeLessThan(pages.a.length)
            } else {
              expect(indices.size).toBe(pages.a.length)
            }
          }
        )
      }
    })
  }

  test('applies isolated styles in the App Router', async ({ browser }) => {
    await openPage(browser, next, '/app-isolated')
    await browser.locator('#app').waitFor({ timeout: 5_000 })
    await expect
      .poll(() => computedCss(browser, '#app', 'color'), { timeout: 3_000 })
      .toBe('rgb(40, 1, 0)')
    const $ = await load('/app-isolated')
    expect($('#app').attr('class')).toBe('app_iso_7f3a')
  })
})
