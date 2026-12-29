// Ported from test/e2e/app-dir/app-css-test-suite.ts
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss, innerText } from '../../../../support/page.ts'
import { element } from '../element.util.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

/** `check()` on a computed style: a try every second for 30 s. */
const checkCss = (browser: Browser, selector: string, property: string, expected: string) =>
  expect(async () => {
    expect(await computedCss(browser, selector, property)).toBe(expected)
  }).toPass({ timeout: 30_000, intervals: [1_000] })

/** `check()` on a value. */
const poll = <T>(read: () => Promise<T>) =>
  expect.poll(read, { timeout: 30_000, intervals: [1_000] })

/** One read of a computed style, once the element is there. */
async function readCss(browser: Browser, selector: string, property: string) {
  await browser.locator(selector).first().waitFor({ state: 'attached', timeout: 5_000 })
  return computedCss(browser, selector, property)
}

const render = async (next: NextApp, pathname: string) => (await fetch(next.url + pathname)).text()

const render$ = async (next: NextApp, pathname: string) =>
  cheerio.load(await render(next, pathname))

export function registerAppCssTests(source: string, group?: 'imports' | 'sass') {
  const next = createNextApp({
    source,
    setup: {
      dependencies: {
        '@picocss/pico': '1.5.7',
        sass: 'latest',
        '@next/mdx': 'workspace:*',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (group === 'sass') return runSassAndHmrTests(next)

  // Only Webpack dev has separate imports and Sass/HMR test files.
  const combined = !isNextDev || isTurbopack || isRspack
  test.describe('css support', () => {
    if (!group) runComponentTests(next)
    if (combined || group === 'imports') runImportTests(next)
  })
  if (combined) runSassAndHmrTests(next)
}

function runComponentTests(next: NextApp) {
  test.describe('server layouts', () => {
    test(
      'should support global css inside server layouts',
      { skip: 'skipped in the source' },
      async ({ browser }) => {
        await openPage(browser, next, '/dashboard')

        // Should body text in red
        await checkCss(browser, '.p', 'color', 'rgb(255, 0, 0)')

        // Should inject global css for .green selectors
        await checkCss(browser, '.green', 'color', 'rgb(0, 128, 0)')
      }
    )

    test('should support css modules inside server layouts', async ({ browser }) => {
      await openPage(browser, next, '/css/css-nested')
      await checkCss(browser, '#server-cssm', 'color', 'rgb(0, 128, 0)')
    })

    test('should support external css imports', async ({ browser }) => {
      await openPage(browser, next, '/css/css-external')
      await checkCss(browser, 'main', 'padding-top', '80px')
    })
  })

  test.describe('server pages', () => {
    test('should support global css inside server pages', async ({ browser }) => {
      await openPage(browser, next, '/css/css-page')
      await checkCss(browser, 'h1', 'color', 'rgb(255, 0, 0)')
    })

    test('should support css modules inside server pages', async ({ browser }) => {
      await openPage(browser, next, '/css/css-page')
      await checkCss(browser, '#cssm', 'color', 'rgb(0, 0, 255)')
    })

    test('should not contain pages css in app dir page', async () => {
      const html = await render(next, '/css/css-page')
      expect(html).not.toContain('/pages/_app.css')
    })

    test('should support css modules shared between server pages', async ({ browser }) => {
      await openPage(browser, next, '/css/css-page-shared-loading')
      await checkCss(browser, '#cssm', 'color', 'rgb(0, 0, 255)')
    })
  })

  test.describe('client layouts', () => {
    test('should support css modules inside client layouts', async ({ browser }) => {
      await openPage(browser, next, '/client-nested')

      // Should render h1 in red
      await checkCss(browser, 'h1', 'color', 'rgb(255, 0, 0)')
    })

    test('should support global css inside client layouts', async ({ browser }) => {
      await openPage(browser, next, '/client-nested')

      // Should render button in red
      await checkCss(browser, 'button', 'color', 'rgb(255, 0, 0)')
    })
  })

  test.describe('client pages', () => {
    test('should support css modules inside client pages', async ({ browser }) => {
      await openPage(browser, next, '/client-component-route')

      // Should render p in red
      await checkCss(browser, 'p', 'color', 'rgb(255, 0, 0)')
    })

    test('should support global css inside client pages', async ({ browser }) => {
      await openPage(browser, next, '/client-component-route')

      // Should render `b` in blue
      await checkCss(browser, 'b', 'color', 'rgb(0, 0, 255)')
    })
  })

  test.describe('client components', () => {
    test('should support css modules inside client page', async ({ browser }) => {
      await openPage(browser, next, '/css/css-client')

      await checkCss(browser, '#css-modules', 'font-size', '100px')
    })

    test('should support css modules inside client components', async ({ browser }) => {
      await openPage(browser, next, '/css/css-client/inner')

      await checkCss(browser, '#client-component', 'font-size', '100px')
    })
  })

  test.describe('special entries', () => {
    test('should include css imported in loading.js', async () => {
      const $ = await render$(next, '/loading-bug/hi')
      // The link tag should be hoist into head with precedence properties
      const styles = $('head link[data-precedence]').length
      expect(styles).toBe(2)

      expect($('body h2').text()).toBe('Loading...')
    })

    test('should include css imported in client template.js', async ({ browser }) => {
      await openPage(browser, next, '/template/clientcomponent')
      await checkCss(browser, 'button', 'font-size', '100px')
    })

    test('should include css imported in server template.js', async ({ browser }) => {
      await openPage(browser, next, '/template/servercomponent')
      await checkCss(browser, 'h1', 'color', 'rgb(255, 0, 0)')
    })

    test('should include css imported in client not-found.js', async ({ browser }) => {
      await openPage(browser, next, '/not-found/clientcomponent')
      await checkCss(browser, 'h1', 'color', 'rgb(255, 0, 0)')
    })

    test('should include css imported in server not-found.js', async ({ browser }) => {
      await openPage(browser, next, '/not-found/servercomponent')
      await checkCss(browser, 'h1', 'color', 'rgb(255, 0, 0)')
    })

    test('should include root layout css for root not-found.js', async ({ browser }) => {
      await openPage(browser, next, '/this-path-does-not-exist')
      await checkCss(browser, 'h1', 'color', 'rgb(210, 105, 30)')
    })

    test('should include css imported in root not-found.js', async ({ browser }) => {
      await openPage(browser, next, '/random-non-existing-path')
      await checkCss(browser, 'h1', 'color', 'rgb(210, 105, 30)')
      await checkCss(browser, 'h1', 'background-color', 'rgb(0, 0, 0)')
    })

    test('should include css imported in error.js', async ({ browser }) => {
      await openPage(browser, next, '/error/client-component')
      await (await element(browser, 'button')).click()

      // Wait for error page to render and CSS to be loaded
      await setTimeout(2000)

      await checkCss(browser, 'button', 'font-size', '50px')
    })
  })
}

function runImportTests(next: NextApp) {
  test.describe('page extensions', () => {
    test('should include css imported in MDX pages', async ({ browser }) => {
      await openPage(browser, next, '/mdx')
      await checkCss(browser, 'h1', 'color', 'rgb(255, 0, 0)')
    })
  })

  test.describe('chunks', () => {
    test('should bundle css resources into chunks', async () => {
      const html = await render(next, '/dashboard')

      const stylesheets = [...html.matchAll(/<link rel="stylesheet" href="[^<]+\.css(\?[^"]+)?"/g)]
        .length
      expect(stylesheets).toBe(3)
    })
  })

  test.describe('css ordering', () => {
    test('should have inner layers take precedence over outer layers', async ({ browser }) => {
      await openPage(browser, next, '/ordering')
      expect(await readCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
      expect(await readCss(browser, 'h2', 'color')).toBe('rgb(255, 0, 0)')
    })
  })

  test.describe('css import URLs', () => {
    test('should not mangle external layers', async ({ browser }) => {
      await openPage(browser, next, '/externalLayer')
      expect(await readCss(browser, 'h1', 'margin')).toBe('5px')
    })

    test('should not mangle relative layers', async ({ browser }) => {
      await openPage(browser, next, '/relativeLayer')
      expect(await readCss(browser, 'h2', 'color')).toBe('rgb(255, 0, 0)')
    })

    // Broken in webpack, see https://github.com/vercel/next.js/issues/89602
    if (isTurbopack) {
      test('should allow the supports attribute', async ({ browser }) => {
        await openPage(browser, next, '/urlSupports')
        expect(await readCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
      })
    }

    test('should work with the media attribute', async ({ browser }) => {
      await openPage(browser, next, '/urlMedia')
      await browser.setViewport({ width: 1000, height: 1000 })
      expect(await readCss(browser, 'h1', 'color')).toBe('rgb(255, 255, 255)')
      await browser.setViewport({ width: 300, height: 300 })
      expect(await readCss(browser, 'h1', 'color')).toBe('rgb(0, 0, 0)')
    })
  })

  if (isNextDev) {
    test('should not affect css orders during HMR', async ({ browser }) => {
      const filePath = 'app/ordering/page.js'
      const origContent = await next.call<string>('readFile', filePath)

      // h1 should be red
      await openPage(browser, next, '/ordering')
      expect(await readCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
      expect(await readCss(browser, 'h2', 'color')).toBe('rgb(255, 0, 0)')

      try {
        await next.patchFile(filePath, origContent.replace('<h1>Hello</h1>', '<h1>Hello!</h1>'))

        // Wait for HMR to trigger
        await poll(() => browser.evaluate(`document.querySelector('h1').textContent`)).toBe(
          'Hello!'
        )
        expect(await readCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
        expect(await readCss(browser, 'h2', 'color')).toBe('rgb(255, 0, 0)')
      } finally {
        await next.patchFile(filePath, origContent)
      }
    })

    // Turbopack doesn't preload styles
    if (!isTurbopack) {
      test('should not preload styles twice during HMR', async ({ browser }) => {
        const filePath = 'app/hmr/page.js'
        const origContent = await next.call<string>('readFile', filePath)

        await openPage(browser, next, '/hmr')

        try {
          await next.patchFile(
            filePath,
            origContent.replace('<div>hello!</div>', '<div>hello world!</div>')
          )

          // Wait for HMR to trigger
          await poll(() => innerText(browser, 'body')).toBe('hello world!')

          expect(
            await browser.evaluate(
              `(() => {
                const tags = document.querySelectorAll('link[rel="preload"][href^="/_next/static/css"]')
                const counts = new Map();
                for (const tag of tags) {
                  counts.set(tag.href + '|' + tag.as, (counts.get(tag.href) || 0) + 1)
                }
                return Math.max(...counts.values())
              })()`
            )
          ).toBe(1)
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })
    }

    test('should reload @import styles during HMR', async ({ browser }) => {
      const filePath = 'app/hmr/import/actual-styles.css'
      const origContent = await next.call<string>('readFile', filePath)

      // background should be red
      await openPage(browser, next, '/hmr/import')
      expect(await readCss(browser, 'body', 'background-color')).toBe('rgb(255, 0, 0)')

      try {
        await next.patchFile(
          filePath,
          origContent.replace('background-color: red;', 'background-color: blue;')
        )

        // Wait for HMR to trigger
        await checkCss(browser, 'body', 'background-color', 'rgb(0, 0, 255)')
      } finally {
        await next.patchFile(filePath, origContent)
      }
    })

    test.describe('multiple entries', () => {
      test(
        'should only inject the same style once if used by different layers',
        { skip: 'skipped in the source' },
        async ({ browser }) => {
          await openPage(browser, next, '/css/css-duplicate-2/client')
          expect(
            await browser.evaluate(
              `[...document.styleSheets].filter(({ cssRules }) =>
                [...cssRules].some(({ cssText }) => (cssText||'').includes('_randomized_string_for_testing_'))
              ).length`
            )
          ).toBe(1)
        }
      )

      test('should deduplicate styles on the module level', async ({ browser }) => {
        await openPage(browser, next, '/css/css-conflict-layers')
        await checkCss(browser, '.btn:not(.btn-blue)', 'background-color', 'rgb(255, 255, 255)')
        await checkCss(browser, '.btn.btn-blue', 'background-color', 'rgb(0, 0, 255)')
      })

      test('should only include the same style once in the flight data', async () => {
        const initialHtml = await render(next, '/css/css-duplicate-2/server')

        if (isTurbopack) {
          expect(initialHtml.match(/app_css_css-duplicate-2_[\w]+\.css/g)!.length).toBe(5)
        } else {
          // Even if it's deduped by Float, it should still only be included once in the payload.

          const matches = initialHtml
            // The same css chunk could be split into 2 RSC script
            // e.g.
            // "/_next/static/css/app/"])</script><script>self.__next_f.push([1,"not-found.css"
            // "/_next/stati"])</script><script>self.__next_f.push([1,"c/css/app/not-found.css?v=1749205445967"
            // to "/_next/static/css/app/not-found.css"
            .replaceAll('"])</script><script>self.__next_f.push([1,"', '')
            .match(/\/_next\/static\/css\/.+?\.css/g)!
            .sort()

          // Heavy on testing React implementation details.
          // Assertions may change often but what needs to be checked on change is if styles are needlessly duplicated in Flight data
          // There are 5 matches, one for the rendered <link> (HTML), one for Float preload (Flight), one for the <link> inside Flight payload.
          // And there is one match for the not found style
          expect(matches).toEqual([
            '/_next/static/css/app/css/css-duplicate-2/layout.css',
            '/_next/static/css/app/css/css-duplicate-2/layout.css',
            '/_next/static/css/app/css/css-duplicate-2/layout.css',
            '/_next/static/css/app/css/layout.css',
            '/_next/static/css/app/css/layout.css',
            '/_next/static/css/app/css/layout.css',
            '/_next/static/css/app/layout.css',
            '/_next/static/css/app/layout.css',
            '/_next/static/css/app/layout.css',
            '/_next/static/css/app/not-found.css',
            '/_next/static/css/app/not-found.css',
            '/_next/static/css/app/not-found.css',
          ])
        }
      })

      test(
        'should only load chunks for the css module that is used by the specific entrypoint',
        { skip: 'skipped in the source' },
        async ({ browser }) => {
          // Visit /b first
          await render(next, '/css/css-duplicate/b')

          await openPage(browser, next, '/css/css-duplicate/a')
          expect(
            await browser.evaluate(
              `[...document.styleSheets].some(({ href }) => href.includes('/a/page.css'))`
            )
          ).toBe(true)

          // Should not load the chunk from /b
          expect(
            await browser.evaluate(
              `[...document.styleSheets].some(({ href }) => href.includes('/b/page.css'))`
            )
          ).toBe(false)
        }
      )
    })
  }
}

function runSassAndHmrTests(next: NextApp) {
  test.describe('sass support', () => {
    test.describe('server layouts', () => {
      test('should support global sass/scss inside server layouts', async ({ browser }) => {
        await openPage(browser, next, '/css/sass/inner')
        // .sass
        expect(await readCss(browser, '#sass-server-layout', 'color')).toBe('rgb(165, 42, 42)')
        // .scss
        expect(await readCss(browser, '#scss-server-layout', 'color')).toBe('rgb(222, 184, 135)')
      })

      test('should support sass/scss modules inside server layouts', async ({ browser }) => {
        await openPage(browser, next, '/css/sass/inner')
        // .sass
        expect(await readCss(browser, '#sass-server-layout', 'background-color')).toBe(
          'rgb(233, 150, 122)'
        )
        // .scss
        expect(await readCss(browser, '#scss-server-layout', 'background-color')).toBe(
          'rgb(139, 0, 0)'
        )
      })
    })

    test.describe('server pages', () => {
      test('should support global sass/scss inside server pages', async ({ browser }) => {
        await openPage(browser, next, '/css/sass/inner')
        // .sass
        expect(await readCss(browser, '#sass-server-page', 'color')).toBe('rgb(245, 222, 179)')
        // .scss
        expect(await readCss(browser, '#scss-server-page', 'color')).toBe('rgb(255, 99, 71)')
      })

      test('should support sass/scss modules inside server pages', async ({ browser }) => {
        await openPage(browser, next, '/css/sass/inner')
        // .sass
        expect(await readCss(browser, '#sass-server-page', 'background-color')).toBe(
          'rgb(75, 0, 130)'
        )
        // .scss
        expect(await readCss(browser, '#scss-server-page', 'background-color')).toBe(
          'rgb(0, 255, 255)'
        )
      })
    })

    test.describe('client layouts', () => {
      test('should support global sass/scss inside client layouts', async ({ browser }) => {
        await openPage(browser, next, '/css/sass-client/inner')
        // .sass
        expect(await readCss(browser, '#sass-client-layout', 'color')).toBe('rgb(165, 42, 42)')
        // .scss
        expect(await readCss(browser, '#scss-client-layout', 'color')).toBe('rgb(222, 184, 135)')
      })

      test('should support sass/scss modules inside client layouts', async ({ browser }) => {
        await openPage(browser, next, '/css/sass-client/inner')
        // .sass
        expect(await readCss(browser, '#sass-client-layout', 'background-color')).toBe(
          'rgb(233, 150, 122)'
        )
        // .scss
        expect(await readCss(browser, '#scss-client-layout', 'background-color')).toBe(
          'rgb(139, 0, 0)'
        )
      })
    })

    test.describe('client pages', () => {
      test('should support global sass/scss inside client pages', async ({ browser }) => {
        await openPage(browser, next, '/css/sass-client/inner')

        // .sass
        await checkCss(browser, '#sass-client-page', 'color', 'rgb(245, 222, 179)')
        // .scss
        await checkCss(browser, '#scss-client-page', 'color', 'rgb(255, 99, 71)')
      })

      test('should support sass/scss modules inside client pages', async ({ browser }) => {
        await openPage(browser, next, '/css/sass-client/inner')
        // .sass
        expect(await readCss(browser, '#sass-client-page', 'background-color')).toBe(
          'rgb(75, 0, 130)'
        )
        // .scss
        expect(await readCss(browser, '#scss-client-page', 'background-color')).toBe(
          'rgb(0, 255, 255)'
        )
      })
    })
  })

  // Pages directory shouldn't be affected when `appDir` is enabled
  test.describe('pages dir', () => {
    if (!isNextDev) {
      test('should include css modules and global css after page transition', async ({
        browser,
      }) => {
        await openPage(browser, next, '/css-modules/page1')
        await (await element(browser, 'a')).click()
        await element(browser, '#page2', 10_000)
        expect(await readCss(browser, 'h1', 'background-color')).toBe('rgb(205, 92, 92)')

        expect(await readCss(browser, '.page-2', 'background-color')).toBe('rgb(255, 228, 181)')
      })
    }
  })

  test.describe('HMR', () => {
    if (isNextDev) {
      test('should support HMR for CSS imports in server components', async ({ browser }) => {
        const filePath = 'app/css/css-page/style.css'
        const origContent = await next.call<string>('readFile', filePath)

        // h1 should be red
        await openPage(browser, next, '/css/css-page')
        expect(await readCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')

        try {
          await next.patchFile(filePath, origContent.replace('red', 'blue'))

          // Wait for HMR to trigger
          await checkCss(browser, 'h1', 'color', 'rgb(0, 0, 255)')
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })

      test('should support HMR for CSS imports in client components', async ({ browser }) => {
        const filePath = 'app/css/css-client/client-page.css'
        const origContent = await next.call<string>('readFile', filePath)

        // h1 should be red
        await openPage(browser, next, '/css/css-client')
        expect(await readCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')

        try {
          await next.patchFile(filePath, origContent.replace('red', 'blue'))

          await checkCss(browser, 'h1', 'color', 'rgb(0, 0, 255)')
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })

      test('should not break HMR when CSS is imported in a server component', async ({
        browser,
      }) => {
        const filePath = 'app/hmr/page.js'
        const origContent = await next.call<string>('readFile', filePath)

        await openPage(browser, next, '/hmr')
        await browser.evaluate(`window.__v = 1`)
        try {
          await next.patchFile(filePath, origContent.replace('hello!', 'hmr!'))
          await poll(() => innerText(browser, 'body')).toBe('hmr!')

          // Make sure it doesn't reload the page
          expect(await browser.evaluate(`window.__v`)).toBe(1)
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })

      test('should not create duplicate link tags during HMR', async ({ browser }) => {
        const filePath = 'app/hmr/global.css'
        const origContent = await next.call<string>('readFile', filePath)

        await openPage(browser, next, '/hmr')
        try {
          await next.patchFile(
            filePath,
            origContent.replace('background: gray;', 'background: red;')
          )
          await checkCss(browser, 'body', 'background-color', 'rgb(255, 0, 0)')

          await poll(() =>
            browser.evaluate(`(() => {
                  const tags = document.querySelectorAll('link[rel="stylesheet"][href^="/_next/static"]')
                  const counts = new Map();
                  for (const tag of tags) {
                    counts.set(tag.href, (counts.get(tag.href) || 0) + 1)
                  }
                  return Math.max(...counts.values())
                })()`)
          ).toBe(1)
        } finally {
          await next.patchFile(filePath, origContent)
        }
      })

      test('should support HMR with sass/scss', async ({ browser }) => {
        const filePath1 = 'app/css/sass/global.scss'
        const origContent1 = await next.call<string>('readFile', filePath1)
        const filePath2 = 'app/css/sass/global.sass'
        const origContent2 = await next.call<string>('readFile', filePath2)

        await openPage(browser, next, '/css/sass/inner')
        // .scss
        expect(await readCss(browser, '#scss-server-layout', 'color')).toBe('rgb(222, 184, 135)')
        // .sass
        expect(await readCss(browser, '#sass-server-layout', 'color')).toBe('rgb(165, 42, 42)')

        try {
          await next.patchFile(filePath1, origContent1.replace('color: burlywood;', 'color: red;'))
          await checkCss(browser, '#scss-server-layout', 'color', 'rgb(255, 0, 0)')
        } finally {
          await next.patchFile(filePath1, origContent1)
        }

        try {
          await next.patchFile(filePath2, origContent2.replace('color: brown', 'color: red'))
          await checkCss(browser, '#sass-server-layout', 'color', 'rgb(255, 0, 0)')
        } finally {
          await next.patchFile(filePath2, origContent2)
        }
      })
    }
  })

  if (isNextDev) {
    test.describe('Suspensey CSS', () => {
      test('should suspend on CSS imports if its slow on client navigation', async ({
        browser,
      }) => {
        await openPage(browser, next, '/suspensey-css')
        await (await element(browser, '#slow')).click()
        await poll(() => innerText(browser, 'body')).toBe('Get back')
        await poll(() => browser.evaluate<string>(`'' + window.__log`)).toMatch(
          /background = rgb\(255, 255, 0\)/
        )
      })
    })
  }
}
