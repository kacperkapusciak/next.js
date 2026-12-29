// Ported from test/development/pages-dir/client-navigation/rendering.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'

const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18
const isRspack = Boolean(process.env.NEXT_RSPACK)

// From next/constants.
const BUILD_MANIFEST = 'build-manifest.json'
const REACT_LOADABLE_MANIFEST = 'react-loadable-manifest.json'

test.describe('Client Navigation rendering', () => {
  const next = createNextApp({
    source: 'test/development/pages-dir/client-navigation/rendering.test.ts',
    setup: {
      files: fileRef('fixture'),
      env: {
        TEST_STRICT_NEXT_HEAD: String(true),
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const fetchPath = (pathname: string) => fetch(next.url + pathname)
  const render = async (pathname: string) => (await fetchPath(pathname)).text()
  const get$ = async (pathname: string) => cheerio.load(await render(pathname))

  test.describe('Rendering via HTTP', () => {
    test('renders a stateless component', async () => {
      const html = await render('/stateless')
      expect(html).toContain('<meta charSet="utf-8" data-next-head=""/>')
      expect(html).toContain('My component!')
    })

    test('should should not contain scripts that are not js', async () => {
      const $ = await get$('/')
      $('script[src]').each((_index, element) => {
        const parsedUrl = new URL($(element).attr('src')!, next.url)
        if (!parsedUrl.pathname.endsWith('.js')) {
          throw new Error(
            `Page includes script that is not a javascript file ${parsedUrl.pathname}`
          )
        }
      })
    })

    test('renders with fragment syntax', async () => {
      const html = await render('/fragment-syntax')
      expect(html.includes('My component!')).toBeTruthy()
    })

    test('renders when component is a forwardRef instance', async () => {
      const html = await render('/forwardRef-component')
      expect(html.includes('This is a component with a forwarded ref')).toBeTruthy()
    })

    test('renders when component is a memo instance', async () => {
      const html = await render('/memo-component')
      expect(html.includes('Memo component')).toBeTruthy()
    })

    test('should render the page with custom extension', async () => {
      const html = await render('/custom-extension')
      expect(html).toContain('<div>Hello</div>')
      expect(html).toContain('<div>World</div>')
    })

    test('should render the page without `err` property', async () => {
      const html = await render('/')
      expect(html).not.toContain('"err"')
    })

    test('should render the page with `nextExport` property', async () => {
      const html = await render('/')
      expect(html).toContain('"nextExport"')
    })

    test('should render the page without `nextExport` property', async () => {
      const html = await render('/async-props')
      expect(html).not.toContain('"nextExport"')
    })

    test('renders styled jsx', async () => {
      const $ = await get$('/styled-jsx')
      const styleId = $('#blue-box').attr('class')
      const style = $('style')

      expect(style.text()).toMatch(new RegExp(`p.${styleId}{color:(?:blue|#00f)`))
    })

    test('renders styled jsx external', async () => {
      const $ = await get$('/styled-jsx-external')
      const styleId = $('#blue-box').attr('class')
      const style = $('style')

      expect(style.text()).toMatch(new RegExp(`p.${styleId}{color:(?:blue|#00f)`))
    })

    test('renders properties populated asynchronously', async () => {
      const html = await render('/async-props')
      expect(html.includes('Diego Milito')).toBeTruthy()
    })

    test('renders a link component', async () => {
      const $ = await get$('/link')
      const link = $('a[href="/about"]')
      expect(link.text()).toBe('About')
    })

    test('getInitialProps circular structure', async ({ browser }) => {
      await openPage(browser, next, '/circular-json-error')

      if (isReact18) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Circular structure in "getInitialProps" result of page "/circular-json-error". https://nextjs.org/docs/messages/circular-structure",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [
             "new Promise <anonymous>",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "Circular structure in "getInitialProps" result of page "/circular-json-error". https://nextjs.org/docs/messages/circular-structure",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": null,
           "stack": [],
         }
        `
        )
      }
    })

    test('getInitialProps should be class method', async ({ browser }) => {
      await openPage(browser, next, '/instance-get-initial-props')

      await expectRedbox(
        browser,
        `
       {
         "description": ""InstanceInitialPropsPage.getInitialProps()" is defined as an instance method - visit https://nextjs.org/docs/messages/get-initial-props-as-an-instance-method for more information.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    })

    test('getInitialProps resolves to null', async ({ browser }) => {
      await openPage(browser, next, '/empty-get-initial-props')

      await expectRedbox(
        browser,
        `
       {
         "description": ""EmptyInitialPropsPage.getInitialProps()" should resolve to an object. But found "null" instead.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    })

    test('default Content-Type', async () => {
      const res = await fetchPath('/stateless')
      expect(res.headers.get('Content-Type')).toMatch('text/html; charset=utf-8')
    })

    test('setting Content-Type in getInitialProps', async () => {
      const res = await fetchPath('/custom-encoding')
      expect(res.headers.get('Content-Type')).toMatch('text/html; charset=iso-8859-2')
    })

    test('should render 404 for _next routes that do not exist', async () => {
      const res = await fetchPath('/_next/abcdef')
      expect(res.status).toBe(404)
    })

    test('should render page that has module.exports anywhere', async () => {
      const res = await fetchPath('/exports')
      expect(res.status).toBe(200)
    })

    test('allows to import .json files', async () => {
      const html = await render('/json')
      expect(html.includes('Vercel')).toBeTruthy()
    })

    test('default export is not a React Component', async ({ browser }) => {
      await openPage(browser, next, '/no-default-export')

      await expectRedbox(
        browser,
        `
       {
         "description": "The default export is not a React Component in page: "/no-default-export"",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    })

    test('error-inside-page', async ({ browser }) => {
      await openPage(browser, next, '/error-inside-page')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "This is an expected error",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "pages/error-inside-page.js (2:9) @ {default export}
         > 2 |   throw new Error('This is an expected error')
             |         ^",
           "stack": [
             "{default export} pages/error-inside-page.js (2:9)",
           ],
         }
        `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "This is an expected error",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "pages/error-inside-page.js (2:9) @ __rspack_default_export
         > 2 |   throw new Error('This is an expected error')
             |         ^",
           "stack": [
             "__rspack_default_export pages/error-inside-page.js (2:9)",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "This is an expected error",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "pages/error-inside-page.js (2:9) @ default
         > 2 |   throw new Error('This is an expected error')
             |         ^",
           "stack": [
             "default pages/error-inside-page.js (2:9)",
           ],
         }
        `
        )
      }
    })

    test('error-in-the-global-scope', async ({ browser }) => {
      await openPage(browser, next, '/error-in-the-global-scope')

      if (isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "aa is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "pages/error-in-the-global-scope.js (1:1) @ module evaluation
         > 1 | aa = 10 //eslint-disable-line
             | ^",
           "stack": [
             "module evaluation pages/error-in-the-global-scope.js (1:1)",
             "<FIXME-next-dist-dir>",
           ],
         }
        `
        )
      } else if (isRspack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "aa is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "pages/error-in-the-global-scope.js (1:1) @ eval
         > 1 | aa = 10 //eslint-disable-line
             | ^",
           "stack": [
             "eval pages/error-in-the-global-scope.js (1:1)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
           ],
         }
        `
        )
      } else {
        await expectRedbox(
          browser,
          `
         {
           "description": "aa is not defined",
           "environmentLabel": null,
           "label": "Runtime ReferenceError",
           "source": "pages/error-in-the-global-scope.js (1:1) @ eval
         > 1 | aa = 10 //eslint-disable-line
             | ^",
           "stack": [
             "eval pages/error-in-the-global-scope.js (1:1)",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
             "<FIXME-next-dist-dir>",
           ],
         }
        `
        )
      }
    })

    test('should set Cache-Control header', async () => {
      // build dynamic page
      await fetchPath('/dynamic/ssr')

      const buildManifest = await next.call<{
        pages: Record<string, string[]>
        devFiles: string[]
      }>('readJSON', `${next.distDir}/${BUILD_MANIFEST}`)
      const reactLoadableManifest = await next.call<Record<string, { files: string[] }>>(
        'readJSON',
        isTurbopack
          ? `${next.distDir}/server/pages/dynamic/ssr/${REACT_LOADABLE_MANIFEST}`
          : `${next.distDir}/${REACT_LOADABLE_MANIFEST}`
      )
      const resources: string[] = []

      const manifestKey = Object.keys(reactLoadableManifest).find((item) => {
        return item
          .replace(/\\/g, '/')
          .endsWith(
            isTurbopack
              ? 'components/hello1.js [client] (ecmascript, next/dynamic entry)'
              : 'ssr.js -> ../../components/hello1'
          )
      })
      expect(manifestKey).toEqual(expect.any(String))

      // test dynamic chunk
      resources.push('/_next/' + reactLoadableManifest[manifestKey!].files[0])

      // test main.js runtime etc
      for (const item of buildManifest.pages['/dynamic/ssr']) {
        resources.push('/_next/' + item)
      }

      for (const item of buildManifest.devFiles) {
        resources.push('/_next/' + item)
      }

      const responses = await Promise.all(resources.map((resource) => fetchPath(resource)))

      responses.forEach((res) => {
        try {
          expect(res.headers.get('Cache-Control')).toBe('no-cache, must-revalidate')
        } catch (err) {
          const error = err as Error
          error.message = res.url + ' ' + error.message
          throw error
        }
      })
    })

    test('asPath', async () => {
      const $ = await get$('/nav/as-path?aa=10')
      expect($('.as-path-content').text()).toBe('/nav/as-path?aa=10')
    })

    test.describe('404', () => {
      test('should 404 on not existent page', async () => {
        const $ = await get$('/non-existent')
        expect($('h1').text()).toBe('404')
        expect($('h2').text()).toBe('This page could not be found.')
      })

      test('should 404 on wrong casing', async () => {
        const $ = await get$('/NaV/aBoUt')
        expect($('h1').text()).toBe('404')
        expect($('h2').text()).toBe('This page could not be found.')
      })

      test('should not 404 for <page>/', async () => {
        const $ = await get$('/nav/about/')
        expect($('.nav-about p').text()).toBe('This is the about page.')
      })

      test('should should not contain a page script in a 404 page', async () => {
        const $ = await get$('/non-existent')
        $('script[src]').each((index, element) => {
          const src = $(element).attr('src')!
          if (src.includes('/non-existent')) {
            throw new Error('Page includes page script')
          }
        })
      })
    })

    test.describe('with the HOC based router', () => {
      test('should navigate as expected', async () => {
        const $ = await get$('/nav/with-hoc')

        expect($('#pathname').text()).toBe('Current path: /nav/with-hoc')
      })

      test('should include asPath', async () => {
        const $ = await get$('/nav/with-hoc')

        expect($('#asPath').text()).toBe('Current asPath: /nav/with-hoc')
      })
    })

    test('should show a valid error when undefined is thrown', async ({ browser }) => {
      await openPage(browser, next, '/throw-undefined')

      await expectRedbox(
        browser,
        `
       {
         "description": "An undefined error was thrown, see here for more info: https://nextjs.org/docs/messages/threw-undefined",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": null,
         "stack": [],
       }
      `
      )
    })
  })
})
