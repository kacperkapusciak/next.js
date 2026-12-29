// Ported from test/production/pages-dir/production/test/index.test.ts
// Sandbox: webpack
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { isTurbopack } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { loadRepoHelper } from '../../../../../support/overlay.ts'
import { innerText } from '../../../../../support/page.ts'
import dynamicImportTests from './dynamic.util.ts'
import { setupProductionPages, waitForCondition } from './fixture.util.ts'
import processEnv from './process-env.util.ts'
import security from './security.util.ts'

const { getPageFileFromPagesManifest, listClientChunks } = await loadRepoHelper<
  typeof import('../../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')
const { BUILD_MANIFEST, PAGES_MANIFEST, REACT_LOADABLE_MANIFEST } = await loadRepoHelper<
  typeof import('../../../../../../packages/next/constants.js')
>('packages/next/constants.js')

const source = 'test/production/pages-dir/production/test/index.test.ts'
const isReact18 = Boolean(process.env.NEXT_TEST_REACT_VERSION?.startsWith('18'))

test.describe('Production Usage', () => {
  const next = setupProductionPages(source)
  const render = async (path: string) => (await fetch(next.url + path)).text()

  test('should not show target deprecation warning', async () => {
    expect(await next.get<string>('cliOutput')).not.toContain(
      'The `target` config is deprecated and will be removed in a future version'
    )
  })

  test('should respond with 405 for POST to static page', async () => {
    const res = await fetch(next.url + '/about', {
      method: 'POST',
    })
    expect(res.status).toBe(405)
    expect(await res.text()).toContain('Method Not Allowed')
  })

  test('should contain generated page count in output', async () => {
    const pageCount = 34
    const cliOutput = await next.get<string>('cliOutput')
    expect(cliOutput).toMatch(new RegExp(`Generating static pages.*\\(0\\/${pageCount}\\)`, 'g'))
    expect(cliOutput).toMatch(
      new RegExp(`Generating static pages.*\\(${pageCount}\\/${pageCount}\\)`, 'g')
    )
    // we should only have 4 segments and the initial message logged out
    expect(cliOutput.match(/Generating static pages/g)!.length).toBe(5)
  })

  test('should output traces', async () => {
    const serverTrace: { version: number; files: string[] } = await next.call<any>(
      'readJSON',
      '.next/next-server.js.nft.json'
    )

    expect(serverTrace.version).toBe(1)
    expect(
      serverTrace.files.some((file) => file.includes('next/dist/server/send-payload.js'))
    ).toBe(true)
    expect(
      serverTrace.files.some((file) => file.includes('next/dist/server/lib/route-resolver.js'))
    ).toBe(false)
    const repoRoot = join(next.testDir, '../../../../')
    expect(
      serverTrace.files.some((file) => {
        const fullPath = join(next.testDir, '.next', file)
        if (!fullPath.startsWith(repoRoot)) {
          console.error(`Found next-server trace file outside repo root`, {
            repoRoot,
            fullPath,
            file,
          })
          return true
        }
        return false
      })
    ).toBe(false)
    expect(
      serverTrace.files.some((file) =>
        file.includes('next/dist/shared/lib/page-path/normalize-page-path.js')
      )
    ).toBe(true)
    expect(
      serverTrace.files.some((file) => file.includes('next/dist/server/load-components.js'))
    ).toBe(true)

    if (process.platform !== 'win32') {
      expect(
        serverTrace.files.some((file) => file.includes('next/dist/compiled/webpack/bundle5.js'))
      ).toBe(false)
      expect(serverTrace.files.some((file) => file.includes('node_modules/sharp'))).toBe(true)
    }

    const checks = [
      {
        page: '/_app',
        tests: [
          /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
          /node_modules\/react\/index\.js/,
          /node_modules\/react\/package\.json/,
          isReact18
            ? /node_modules\/react\/cjs\/react\.production\.min\.js/
            : /node_modules\/react\/cjs\/react\.production\.js/,
        ],
        notTests: [/\0/, /\?/, /!/],
      },
      {
        page: '/client-error',
        tests: [
          /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
          /chunks\/.*?\.js/,
          /node_modules\/react\/index\.js/,
          /node_modules\/react\/package\.json/,
          isReact18
            ? /node_modules\/react\/cjs\/react\.production\.min\.js/
            : /node_modules\/react\/cjs\/react\.production\.js/,
          /node_modules\/next/,
        ],
        notTests: [/\0/, /\?/, /!/],
      },
      {
        page: '/index',
        tests: [
          /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
          /chunks\/.*?\.js/,
          /node_modules\/react\/index\.js/,
          /node_modules\/react\/package\.json/,
          isReact18
            ? /node_modules\/react\/cjs\/react\.production\.min\.js/
            : /node_modules\/react\/cjs\/react\.production\.js/,
          /node_modules\/next/,
          /node_modules\/nanoid\/index\.js/,
          /node_modules\/nanoid\/url-alphabet\/index\.js/,
          /node_modules\/es5-ext\/array\/from\/index\.js/,
        ],
        notTests: [/next\/dist\/pages\/_error\.js/, /\0/, /\?/, /!/],
      },
      {
        page: '/next-import',
        tests: [
          /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
          /chunks\/.*?\.js/,
          /node_modules\/react\/index\.js/,
          /node_modules\/react\/package\.json/,
          isReact18
            ? /node_modules\/react\/cjs\/react\.production\.min\.js/
            : /node_modules\/react\/cjs\/react\.production\.js/,
          /node_modules\/next/,
        ],
        notTests: [/next\/dist\/server\/next\.js/, /next\/dist\/bin/, /\0/, /\?/, /!/],
      },
      {
        page: '/api',
        tests: [/(webpack-runtime\.js|\[turbopack\]_runtime\.js)/, /\/logo\.module\.css/],
        notTests: [/next\/dist\/server\/next\.js/, /next\/dist\/bin/, /\0/, /\?/, /!/],
      },
      {
        page: '/api/readfile-dirname',
        tests: [/(webpack-api-runtime\.js|\[turbopack\]_runtime\.js)/, /static\/data\/item\.txt/],
        notTests: [/next\/dist\/server\/next\.js/, /next\/dist\/bin/, /\0/, /\?/, /!/],
      },
      {
        page: '/api/readfile-processcwd',
        tests: [/(webpack-api-runtime\.js|\[turbopack\]_runtime\.js)/, /static\/data\/item\.txt/],
        notTests: [/next\/dist\/server\/next\.js/, /next\/dist\/bin/, /\0/, /\?/, /!/],
      },
    ]

    for (const check of checks) {
      const { version, files }: { version: number; files: string[] } = await next.call<any>(
        'readJSON',
        join('.next/server/pages/', check.page + '.js.nft.json')
      )
      expect(version).toBe(1)
      expect([...new Set(files)].length).toBe(files.length)

      expect(
        check.tests.every((item) => {
          if (files.some((file) => item.test(file))) {
            return true
          }
          console.error(`Failed to find ${item} for page ${check.page} in`, files)
          return false
        })
      ).toBe(true)

      if (sep === '/') {
        expect(
          check.notTests.some((item) => {
            if (files.some((file) => item.test(file))) {
              console.error(`Found unexpected ${item} in`, files)
              return true
            }
            return false
          })
        ).toBe(false)
      }
    }
  })

  // This test checks webpack chunks in particular
  test(
    'should not contain currentScript usage for publicPath',
    { skip: isTurbopack && 'webpack only' },
    async () => {
      const globResult = readdirSync(join(next.testDir, '.next/static/chunks')).filter((file) =>
        /^webpack-.*\.js$/.test(file)
      )

      if (globResult.length !== 1) {
        throw new Error('could not find webpack-hash.js chunk')
      }

      const content = await next.call<string>(
        'readFile',
        join('.next/static/chunks', globResult[0])
      )
      expect(content).not.toContain('.currentScript')
    }
  )

  // This test checks webpack chunks in particular
  test(
    'should not contain rsc APIs in main chunk',
    { skip: isTurbopack && 'webpack only' },
    async () => {
      const globResult = readdirSync(join(next.testDir, '.next/static/chunks')).filter((file) =>
        /^main-.*\.js$/.test(file)
      )

      if (globResult.length !== 1) {
        throw new Error('could not find main js chunk')
      }

      const content = readFileSync(join(next.testDir, '.next/static/chunks', globResult[0]), 'utf8')
      expect(content).not.toContain('useRefreshRoot')
    }
  )

  test.describe('With basic usage', () => {
    test('should render the page', async () => {
      const html = await render('/')
      expect(html).toMatch(/Hello World/)
    })

    test(
      'should handle bad Promise polyfill',
      { skip: 'Internet Explorer only' },
      async ({ browser }) => {
        await openPage(browser, next, '/bad-promise')
        expect(await browser.evaluate('window.didRender')).toBe(true)
      }
    )

    test(
      'should polyfill RegExp successfully',
      { skip: 'Internet Explorer only' },
      async ({ browser }) => {
        await openPage(browser, next, '/regexp-polyfill')
        expect(await browser.evaluate('window.didRender')).toBe(true)

        await expect(async () => {
          expect(await browser.evaluate('window.isSticky')).toBe(true)
          expect(await browser.evaluate('window.isMatch1')).toBe(true)
          expect(await browser.evaluate('window.isMatch2')).toBe(false)
        }).toPass({ timeout: 3_000 })
      }
    )

    test('should polyfill Node.js modules', async ({ browser }) => {
      await openPage(browser, next, '/node-browser-polyfills')
      await waitForCondition(browser, 'window.didRender')

      const data = browser.locator('#node-browser-polyfills')
      await data.waitFor({ timeout: 10_000 })
      const parsedData = JSON.parse((await data.textContent())!)

      expect(parsedData.vm).toBe(105)
      expect(parsedData.hash).toBe(
        'b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9'
      )
      expect(parsedData.path).toBe('/hello/world/test.txt')
      expect(parsedData.buffer).toBe('hello world')
      expect(parsedData.stream).toBe(true)
    })

    test('should allow etag header support', async () => {
      const etag = (await fetch(next.url + '/')).headers.get('ETag')

      const headers = { 'If-None-Match': etag! }
      const res2 = await fetch(next.url + '/', {
        headers,
        // undici injects Cache-Control: no-cache into requests with
        // conditional headers, which would defeat the etag freshness check.
        cache: 'force-cache',
      })
      expect(res2.status).toBe(304)
    })

    test('should allow etag header support with getStaticProps', async () => {
      const etag = (await fetch(next.url + '/fully-static')).headers.get('ETag')

      const headers = { 'If-None-Match': etag! }
      const res2 = await fetch(next.url + '/fully-static', {
        headers,
        // undici injects Cache-Control: no-cache into requests with
        // conditional headers, which would defeat the etag freshness check.
        cache: 'force-cache',
      })
      expect(res2.status).toBe(304)
    })

    // TODO: should we generate weak etags for streaming getServerSideProps?
    // this is currently not expected to work with react-18
    test(
      'should allow etag header support with getServerSideProps',
      { skip: 'Skipped in the source' },
      async () => {
        const etag = (await fetch(next.url + '/fully-dynamic')).headers.get('ETag')

        const headers = { 'If-None-Match': etag! }
        const res2 = await fetch(next.url + '/fully-dynamic', {
          headers,
        })
        expect(res2.status).toBe(304)
      }
    )

    test('should have X-Powered-By header support', async () => {
      const header = (await fetch(next.url + '/')).headers.get('X-Powered-By')

      expect(header).toBe('Next.js')
    })

    test('should render 404 for routes that do not exist', async () => {
      const res = await fetch(next.url + '/abcdefghijklmno')
      const text = await res.text()
      const $html = cheerio.load(text)
      expect($html('html').text()).toMatch(/404/)
      expect(text).toMatch(/"statusCode":404/)
      expect(res.status).toBe(404)
    })

    test('should render 404 for /_next/static route', async () => {
      const html = await render('/_next/static')
      expect(html).toMatch(/This page could not be found/)
    })

    test('should render 200 for POST on page', async () => {
      const res = await fetch(next.url + '/fully-dynamic', {
        method: 'POST',
      })
      expect(res.status).toBe(200)
    })

    test('should render 404 for POST on missing page', async () => {
      const res = await fetch(next.url + '/fake-page', {
        method: 'POST',
      })
      expect(res.status).toBe(404)
    })

    test('should render 404 for _next routes that do not exist', async () => {
      const res = await fetch(next.url + '/_next/abcdef')
      expect(res.status).toBe(404)
    })

    test('should render 404 even if the HTTP method is not GET or HEAD', async () => {
      const methods = ['POST', 'PUT', 'DELETE']
      for (const method of methods) {
        const res = await fetch(next.url + '/_next/abcdef', {
          method,
        })
        expect(res.status).toBe(404)
      }
    })

    test('should render 404 for dotfiles in /static', async () => {
      const res = await fetch(next.url + '/static/.env')
      expect(res.status).toBe(404)
    })

    test('should return 405 method on static then GET and HEAD', async () => {
      const res = await fetch(next.url + '/static/data/item.txt', {
        method: 'POST',
      })
      expect(res.headers.get('allow')!.includes('GET')).toBe(true)
      expect(res.status).toBe(405)
    })

    test('should return 412 on static file when If-Unmodified-Since is provided and file is modified', async () => {
      const buildManifest = await next.call<any>('readJSON', '.next/build-manifest.json')

      const files: string[] = buildManifest.pages['/']
      const assetQuery = await next.call<string>('getAssetQuery')

      expect(files.length).toBeGreaterThan(0)

      for (const file of files) {
        const res = await fetch(next.url + `/_next/${encodeURI(file)}${assetQuery}`, {
          method: 'GET',
          headers: {
            'if-unmodified-since': 'Fri, 12 Jul 2019 20:00:13 GMT',
          },
        })
        expect(res.status).toBe(412)
      }
    })

    test('should return 200 on static file if If-Unmodified-Since is invalid date', async () => {
      const buildManifest = await next.call<any>('readJSON', '.next/build-manifest.json')

      const files: string[] = buildManifest.pages['/']
      const assetQuery = await next.call<string>('getAssetQuery')

      expect(files.length).toBeGreaterThan(0)

      for (const file of files) {
        const res = await fetch(next.url + `/_next/${encodeURI(file)}${assetQuery}`, {
          method: 'GET',
          headers: { 'if-unmodified-since': 'nextjs' },
        })
        expect(res.status).toBe(200)
      }
    })

    test('should set Content-Length header', async () => {
      const res = await fetch(next.url + '/')
      expect(res.headers.get('Content-Length')).toBeDefined()
    })

    test('should set Cache-Control header', async () => {
      const buildManifest = await next.call<any>('readJSON', `.next/${BUILD_MANIFEST}`)
      const reactLoadableManifest = await next.call<any>(
        'readJSON',
        isTurbopack
          ? `.next/server/pages/dynamic/css/${REACT_LOADABLE_MANIFEST}`
          : `.next/${REACT_LOADABLE_MANIFEST}`
      )

      const resources = new Set<string>()

      let manifestKey: string
      if (isTurbopack) {
        // the key is an arbitrary and changing number for Turbopack prod, but each page has its own manifest
        expect(Object.keys(reactLoadableManifest).length).toBe(1)
        manifestKey = Object.keys(reactLoadableManifest)[0]
        expect(typeof manifestKey).toBe('string')
      } else {
        manifestKey = Object.keys(reactLoadableManifest).find((item) =>
          item
            .replace(/\\/g, '/')
            .endsWith('dynamic/css.js -> ../../components/dynamic-css/with-css')
        )!
      }

      // test dynamic chunk
      reactLoadableManifest[manifestKey].files.forEach((f: string) => {
        resources.add('/' + f)
      })

      // test main.js runtime etc
      for (const item of buildManifest.pages['/']) {
        resources.add('/' + item)
      }

      const assets = await listClientChunks(join(next.testDir, '.next'))

      const cssStaticAssets = assets.filter((f) => /\.css$/.test(f))
      expect(cssStaticAssets.length).toBeGreaterThanOrEqual(1)
      if (!isTurbopack) {
        expect(cssStaticAssets[0]).toMatch(/[\\/]css[\\/]/)
      }
      const mediaStaticAssets = assets.filter((f) => /\.svg$/.test(f))
      expect(mediaStaticAssets.length).toBeGreaterThanOrEqual(1)
      if (!isTurbopack) {
        expect(mediaStaticAssets[0]).toMatch(/[\\/]media[\\/]/)
      }
      ;[...cssStaticAssets, ...mediaStaticAssets].forEach((asset) => {
        resources.add(`/${asset.replace(/\\+/g, '/')}`)
      })

      const assetQuery = await next.call<string>('getAssetQuery')
      const responses = await Promise.all(
        [...resources].map((resource) =>
          fetch(next.url + `/_next/${encodeURI(resource)}${assetQuery}`)
        )
      )

      responses.forEach((res) => {
        expect(res.headers.get('Cache-Control'), res.url).toBe(
          'public, max-age=31536000, immutable'
        )
      })
    })

    test('should set correct Cache-Control header for static 404s', async () => {
      // this is to fix where 404 headers are set to 'public, max-age=31536000, immutable'
      const res = await fetch(next.url + `/_next//static/common/bad-static.js`)

      expect(res.status).toBe(404)
      expect(res.headers.get('Cache-Control')).toBe(
        'private, no-cache, no-store, max-age=0, must-revalidate'
      )
    })

    test('should block special pages', async () => {
      const urls = ['/_document', '/_app']
      for (const url of urls) {
        const html = await render(url)
        expect(html).toMatch(/404/)
      }
    })

    test('should not contain customServer in NEXT_DATA', async () => {
      const html = await render('/')
      const $ = cheerio.load(html)
      expect('customServer' in JSON.parse($('#__NEXT_DATA__').text())).toBe(false)
    })
  })

  test.describe('API routes', () => {
    test('should work with pages/api/index.js', async () => {
      const res = await fetch(next.url + `/api`)
      const body = await res.text()
      expect(body).toEqual('API index works')
    })

    test('should work with pages/api/hello.js', async () => {
      const res = await fetch(next.url + `/api/hello`)
      const body = await res.text()
      expect(body).toEqual('API hello works')
    })

    // Today, `__dirname` usage fails because Next.js moves the source file
    // to .next/server/pages/api but it doesn't move the asset file.
    // In the future, it would be nice to make `__dirname` work too.
    test('does not work with pages/api/readfile-dirname.js', async () => {
      const res = await fetch(next.url + `/api/readfile-dirname`)
      expect(res.status).toBe(500)
    })

    test('should work with pages/api/readfile-processcwd.js', async () => {
      const res = await fetch(next.url + `/api/readfile-processcwd`)
      const body = await res.text()
      expect(body).toBe('item')
    })

    test('should work with dynamic params and search string', async () => {
      const res = await fetch(next.url + `/api/post-1?val=1`)
      const body = await res.json()

      expect(body).toEqual({ val: '1', post: 'post-1' })
    })
  })

  test.describe('Runtime errors', () => {
    test('should render a server side error on the client side', async ({ browser }) => {
      await openPage(browser, next, '/error-in-ssr-render')
      await expect(async () => {
        const text = await innerText(browser, 'body')
        // this makes sure we don't leak the actual error to the client side in production
        expect(text).toMatch(/Internal Server Error\./)
        const headingText = await innerText(browser, 'h1')
        // This makes sure we render statusCode on the client side correctly
        expect(headingText).toBe('500')
      }).toPass({ timeout: 3_000 })
    })

    test('should render a client side component error', async ({ browser }) => {
      await openPage(browser, next, '/error-in-browser-render')
      await expect(async () => {
        const text = await innerText(browser, 'body')
        expect(text).toMatch(/Application error: a client-side exception has occurred/)
      }).toPass({ timeout: 3_000 })
    })

    test('should call getInitialProps on _error page during a client side component error', async ({
      browser,
    }) => {
      await openPage(browser, next, '/error-in-browser-render-status-code')
      await expect(async () => {
        const text = await innerText(browser, 'body')
        expect(text).toMatch(/This page could not be found\./)
      }).toPass({ timeout: 3_000 })
    })
  })

  test('should not expose the compiled page file in development', async () => {
    await fetch(next.url + `/stateless`) // make sure the stateless page is built
    const clientSideJsRes = await fetch(
      next.url + '/_next/development/static/development/pages/stateless.js'
    )
    expect(clientSideJsRes.status).toBe(404)
    const clientSideJsBody = await clientSideJsRes.text()
    expect(clientSideJsBody).toMatch(/404/)

    const serverSideJsRes = await fetch(
      next.url + '/_next/development/server/static/development/pages/stateless.js'
    )
    expect(serverSideJsRes.status).toBe(404)
    const serverSideJsBody = await serverSideJsRes.text()
    expect(serverSideJsBody).toMatch(/404/)
  })

  test('should not put backslashes in pages-manifest.json', () => {
    // Whatever platform you build on, pages-manifest.json should use forward slash (/)
    // See: https://github.com/vercel/next.js/issues/4920
    const pagesManifest: Record<string, string> = JSON.parse(
      readFileSync(join(next.testDir, '.next', 'server', PAGES_MANIFEST), 'utf8')
    )

    for (let key of Object.keys(pagesManifest)) {
      expect(key).not.toMatch(/\\/)
      expect(pagesManifest[key]).not.toMatch(/\\/)
    }
  })

  test('should handle failed param decoding', async () => {
    const html = await render('/invalid-param/%DE~%C7%1fY/')
    expect(html).toMatch(/400/)
    expect(html).toMatch(/Bad Request/)
  })

  test('should replace static pages with HTML files', async () => {
    const pages = ['/about', '/another', '/counter', '/dynamic', '/prefetch']
    for (const page of pages) {
      const file = getPageFileFromPagesManifest(next.testDir, page)

      expect(file.endsWith('.html')).toBe(true)
    }
  })

  test('should not replace non-static pages with HTML files', async () => {
    const pages = ['/api', '/external-and-back', '/finish-response']

    for (const page of pages) {
      const file = getPageFileFromPagesManifest(next.testDir, page)

      expect(file.endsWith('.js')).toBe(true)
    }
  })

  test('should not emit stats', async () => {
    expect(existsSync(join(next.testDir, '.next', 'next-stats.json'))).toBe(false)
  })

  test('should contain the Next.js version in window export', async ({ browser }) => {
    await openPage(browser, next, '/about')
    const version = await browser.evaluate('window.next.version')
    expect(version).toBeTruthy()
    expect(version).toBe(
      (await next.call<any>('readJSON', 'node_modules/next/package.json')).version
    )

    const turbopack = await browser.evaluate('window.next.turbopack')
    if (isTurbopack) {
      expect(turbopack).toBe(true)
    } else {
      expect(turbopack).toBeFalsy()
    }
  })

  test('should clear all core performance marks', async ({ browser }) => {
    await openPage(browser, next, '/fully-dynamic')

    const currentPerfMarks = await browser.evaluate(
      `window.performance.getEntriesByType('mark').map((mark) => mark.name)`
    )
    const allPerfMarks = ['beforeRender', 'afterHydrate', 'afterRender', 'routeChange']

    allPerfMarks.forEach((name) => expect(currentPerfMarks).not.toContain(name))
  })

  test('should not clear custom performance marks', async ({ browser }) => {
    await openPage(browser, next, '/mark-in-head')

    const customMarkFound = await browser.evaluate(
      `window.performance.getEntriesByType('mark').filter(function(e) {
        return e.name === 'custom-mark'
      }).length === 1`
    )
    expect(customMarkFound).toBe(true)
  })

  test('should have defer on all script tags', async () => {
    const html = await render('/')
    const $ = cheerio.load(html)
    let missing = false

    for (const script of $('script').toArray()) {
      // application/json doesn't need async
      if (
        // Inline scripts (no `src`) can't be deferred.
        !script.attribs.src ||
        script.attribs.type === 'application/json' ||
        script.attribs.src.includes('polyfills')
      ) {
        continue
      }

      if (script.attribs.defer !== '' || script.attribs.async === '') {
        missing = true
      }
    }
    expect(missing).toBe(false)
  })

  test('should only have one DOCTYPE', async () => {
    const html = await render('/')
    expect(html).toMatch(/^<!DOCTYPE html><html/)
  })

  dynamicImportTests(next)

  processEnv(next)
  security(next)
})
