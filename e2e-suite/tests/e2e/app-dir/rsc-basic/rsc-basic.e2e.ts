// Ported from test/e2e/app-dir/rsc-basic/rsc-basic.test.ts
// Sandbox: fresh webpack
import { createRequire } from 'node:module'
import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { NEXT_RSC_UNION_QUERY, RSC_HEADER } from 'next/dist/client/components/app-router-headers.js'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
} from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { innerText } from '../../../../support/page.ts'
import { element } from '../element.util.ts'

// TODO: We should decide on an established pattern for gating test assertions
// on experimental flags. For example, as a first step we could all the common
// gates like this one into a single module.
const isPPREnabledByDefault = process.env.__NEXT_CACHE_COMPONENTS === 'true'

const distDir = isNextDev ? '.next/dev' : '.next'

const require = createRequire(import.meta.url)

interface ClientReferenceManifest {
  clientModules: Record<string, unknown>
  ssrModuleMapping?: unknown
  rscModuleMapping?: unknown
}

/** Loads the client reference manifest of a route, like the helper in `next-test-utils`. */
function getClientReferenceManifest(next: NextApp, route: string): ClientReferenceManifest {
  const modulePath = require.resolve(
    path.join(next.testDir, next.distDir, `server/app${route}_client-reference-manifest.js`)
  )
  const scope = globalThis as { __RSC_MANIFEST?: Record<string, ClientReferenceManifest> }

  // Loading the manifest sets `globalThis.__RSC_MANIFEST`.
  delete scope.__RSC_MANIFEST
  delete require.cache[modulePath]
  require(modulePath)

  const manifest = scope.__RSC_MANIFEST![route]

  // Sanity check
  expect(
    manifest.clientModules || manifest.ssrModuleMapping || manifest.rscModuleMapping
  ).toBeDefined()

  return manifest
}

/** The element is attached and has no text. It may have no size, so it need not be visible. */
async function expectEmpty(browser: Browser, selector: string) {
  await browser.locator(selector).first().waitFor({ state: 'attached', timeout: 5_000 })
  expect(await innerText(browser, selector)).toBe('')
}

async function resolveStreamResponse(
  response: Response,
  onData: (text: string, result: string) => void = () => {}
) {
  let result = ''

  const decoder = new TextDecoder()
  for await (const chunk of response.body!) {
    const text = decoder.decode(chunk, { stream: true })
    result += text
    onData(text, result)
  }
  result += decoder.decode()
  return result
}

test.describe('app dir - rsc basics', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/rsc-basic/rsc-basic.test.ts',
    setup: {
      resolutions: {
        '@babel/core': '7.22.18',
        '@babel/parser': '7.22.16',
        '@babel/types': '7.22.17',
        '@babel/traverse': '7.22.18',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (pathname: string, init?: RequestInit) =>
    (await fetch(next.url + pathname, init)).text()
  const render$ = async (pathname: string) => cheerio.load(await render(pathname))

  if (isNextDev && !isTurbopack) {
    test('should have correct client references keys in manifest', async () => {
      await render('/')
      await expect(() => {
        // Check that the client-side manifest is correct before any requests
        const clientReferenceManifest = getClientReferenceManifest(next, '/page')
        const clientModulesNames = Object.keys(clientReferenceManifest.clientModules)
        expect(
          clientModulesNames.filter((name) => {
            const [, key] = name.split('#', 2)
            return !(key === undefined || key === '' || key === 'default')
          })
        ).toEqual([])
      }).toPass({ timeout: 3_000 })
    })
  }

  test.describe('next internal shared context', () => {
    test('should not error if just load next/navigation module in pages/api', async () => {
      const res = await fetch(next.url + '/api/navigation')
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('just work')
    })

    test('should not error if just load next/router module in app page', async () => {
      const res = await fetch(next.url + '/shared-context/server')
      expect(res.status).toBe(200)
      expect(await res.text()).toContain('just work')
    })
  })

  test('should correctly render page returning null', async ({ browser }) => {
    await openPage(browser, next, '/return-null/page')
    await expectEmpty(browser, '#return-null-layout')
  })

  test('should correctly render component returning null', async ({ browser }) => {
    await openPage(browser, next, '/return-null/component')
    await expectEmpty(browser, '#return-null-layout')
  })

  test('should correctly render layout returning null', async ({ browser }) => {
    await openPage(browser, next, '/return-null/layout')
    await expectEmpty(browser, '#return-null-layout')
  })

  test('should correctly render page returning undefined', async ({ browser }) => {
    await openPage(browser, next, '/return-undefined/page')
    await expectEmpty(browser, '#return-undefined-layout')
  })

  test('should correctly render component returning undefined', async ({ browser }) => {
    await openPage(browser, next, '/return-undefined/component')
    await expectEmpty(browser, '#return-undefined-layout')
  })

  test('should correctly render layout returning undefined', async ({ browser }) => {
    await openPage(browser, next, '/return-undefined/layout')
    await expectEmpty(browser, '#return-undefined-layout')
  })

  test('should handle named client components imported as page', async () => {
    const $ = await render$('/reexport-named')
    expect($('#client-title').text()).toBe('Client Title')
  })

  test('should handle client components imported as namespace', async () => {
    const $ = await render$('/reexport-namespace')
    expect($('#foo').text()).toBe('Foo')
  })

  test('should render server components correctly', async () => {
    const homeHTML = await render('/', {
      headers: {
        'x-next-test-client': 'test-util',
      },
    })

    // should have only 1 DOCTYPE
    expect(homeHTML).toMatch(/^<!DOCTYPE html><html/)
    // should have default metadata when there's nothing additional provided
    expect(homeHTML).toContain('<meta charSet="utf-8"/>')
    expect(homeHTML).toContain(
      '<meta name="viewport" content="width=device-width, initial-scale=1"/>'
    )

    expect(homeHTML).toContain('header:test-util')

    const inlineFlightContents: string[] = []
    const $ = cheerio.load(homeHTML)
    expect($('h1').text()).toBe('component:index.server')
    $('script').each((_index, tag) => {
      const content = $(tag).text()
      if (content) inlineFlightContents.push(content)
    })

    const internalQueries = [
      '__nextFallback',
      '__nextLocale',
      '__nextDefaultLocale',
      '__nextIsNotFound',
    ]

    const hasNextInternalQuery = inlineFlightContents.some((content) =>
      internalQueries.some((query) => content.includes(query))
    )
    expect(hasNextInternalQuery).toBe(false)
    expect(await next.get('cliOutput')).not.toContain(
      'Each child in a list should have a unique "key" prop'
    )
  })

  test('should reuse the inline flight response without sending extra requests', async ({
    browser,
  }) => {
    const flightRequests: string[] = []
    let requestsCount = 0
    await openPage(browser, next, '/root', {
      beforePageLoad(page) {
        page.on('request', (request) => {
          requestsCount++
          const headers = request.headers()
          if (
            headers['rsc'] === '1' &&
            // Prefetches also include `rsc`
            headers['next-router-prefetch'] !== '1'
          ) {
            flightRequests.push(request.url())
          }
        })
      },
    })

    await waitForIdleNetwork()

    expect(requestsCount).toBeGreaterThan(0)
    expect(flightRequests).toEqual([])
  })

  test('should support multi-level server component imports', async () => {
    const html = await render('/multi')
    expect(html).toContain('bar.server.js:')
    expect(html).toContain('foo.client')
  })

  test('should create client reference successfully for all file conventions', async () => {
    const html = await render('/conventions')
    expect(html).toContain('it works')
  })

  test('should be able to navigate between rsc routes', async ({ browser }) => {
    await openPage(browser, next, '/root')

    await (await element(browser, '#goto-next-link', 10_000)).click()
    await setTimeout(1000)
    await expect.poll(() => browser.url(), { timeout: 30_000 }).toBe(`${next.url}/next-api/link`)
    await (await element(browser, '#goto-home', 10_000)).click()
    await setTimeout(1000)
    await expect.poll(() => browser.url(), { timeout: 30_000 }).toBe(`${next.url}/root`)
    const content = await (await element(browser, 'body')).textContent()
    expect(content).toContain('component:root.server')

    await (await element(browser, '#goto-streaming-rsc', 10_000)).click()

    // Wait for navigation and streaming to finish.
    await expect(browser.locator('#content').first()).toHaveText('next_streaming_data', {
      timeout: 30_000,
    })
    expect(await browser.url()).toBe(`${next.url}/streaming-rsc`)
  })

  test('should handle streaming server components correctly', async ({ browser }) => {
    await openPage(browser, next, '/streaming-rsc')
    const content = await browser.evaluate(`document.querySelector('#content').innerText`)
    expect(content).toBe('next_streaming_data')
  })

  test('should track client components in dynamic imports', async () => {
    const html = await render('/dynamic')
    expect(html).toContain('dynamic data!')
  })

  for (const runtime of ['node', 'edge']) {
    test.describe(`client references with TLA (${runtime})`, () => {
      let url = `/async-client${runtime === 'edge' ? '/edge' : ''}`

      test('should support TLA in sync client reference imports', async () => {
        const html = await render(url + '/sync')
        expect(html).toContain('client async')
      })

      test('should support TLA in lazy client reference', async () => {
        const html = await render(url + '/lazy')
        expect(html).toContain('client async')
      })
    })
  }

  if (isPPREnabledByDefault) {
    // TODO: Figure out why this test is flaky when PPR is enabled
  } else {
    test('should support next/link in server components', async ({ browser }) => {
      const $ = await render$('/next-api/link')
      const linkText = $('body a[href="/root"]').text()

      expect(linkText).toContain('home')

      await openPage(browser, next, '/next-api/link')

      // We need to make sure the app is fully hydrated before clicking, otherwise
      // it will be a full redirection instead of being taken over by the next
      // router. This timeout prevents it being flaky caused by fast refresh's
      // rebuilding event.
      await setTimeout(1000)
      await browser.evaluate('window.beforeNav = 1')

      await (await element(browser, '#next_id', 10_000)).click()
      await expect(browser.locator('#query').first()).toHaveText('query:1', { timeout: 30_000 })

      await (await element(browser, '#next_id', 10_000)).click()
      await expect(browser.locator('#query').first()).toHaveText('query:2', { timeout: 30_000 })

      if (isNextDev) {
        expect(await browser.evaluate('window.beforeNav')).toBe(1)
      }
    })
  }

  // Only dev needs a separate worker. Reuse the build in other modes.
  if (!isNextDev) {
    test('should link correctly with next/link without mpa navigation to the page', async ({
      browser,
    }) => {
      // Select the button which is not hidden but rendered
      const selector = '#goto-next-link'
      await openPage(browser, next, '/root')

      await browser.evaluate('window.didNotReloadPage = true')
      await (await element(browser, selector)).click()
      await element(browser, '#query', 10_000)

      expect(await browser.evaluate('window.didNotReloadPage')).toBe(true)

      const text = await (await element(browser, '#query')).textContent()
      expect(text).toBe('query:0')
    })

    test('should escape streaming data correctly', async ({ browser }) => {
      await openPage(browser, next, '/escaping-rsc')
      const manipulated = await browser.evaluate('window.__manipulated_by_injection ?? null')
      expect(manipulated).toBe(null)
    })

    test('should render built-in 404 page for missing route if pagesDir is not presented', async () => {
      const res = await fetch(next.url + '/does-not-exist')

      expect(res.status).toBe(404)
      const html = await res.text()
      expect(html).toContain('This page could not be found')
    })

    test('should suspense next/legacy/image in server components', async () => {
      const $ = await render$('/next-api/image-legacy')
      const imageTag = $('#myimg')

      expect(imageTag.attr('src')).toContain('data:image')
    })

    test('should suspense next/image in server components', async () => {
      const $ = await render$('/next-api/image-new')
      const imageTag = $('#myimg')

      expect(imageTag.attr('src')).toMatch(/test.+jpg/)
    })

    test('should handle various kinds of exports correctly', async ({ browser }) => {
      const $ = await render$('/various-exports')
      const content = $('body').text()

      expect(content).toContain('abcde')
      expect(content).toContain('default-export-arrow.client')
      expect(content).toContain('named.client')

      await openPage(browser, next, '/various-exports')
      const hydratedContent = await (await element(browser, 'body', 10_000)).textContent()

      expect(hydratedContent).toContain('abcde')
      expect(hydratedContent).toContain('default-export-arrow.client')
      expect(hydratedContent).toContain('named.client')
      expect(hydratedContent).toContain('cjs-shared')
      expect(hydratedContent).toContain('cjs-client')
      expect(hydratedContent).toContain('Export All: one, two, two')
    })

    test('should support native modules in server component', async () => {
      const $ = await render$('/native-module')
      const content = $('body').text()

      expect(content).toContain('fs: function')
      expect(content).toContain('foo.client')
    })

    test('should resolve different kinds of components correctly', async () => {
      const $ = await render$('/shared')
      const main = $('#main').html()!
      const content = $('#bar').text()

      // Should have 5 occurrences of "client_component".
      expect(Array.from(main.matchAll(/client_component/g)).length).toBe(5)

      // Should have 2 occurrences of "shared:server", and 2 occurrences of
      // "shared:client".
      const sharedServerModule = Array.from(main.matchAll(/shared:server:(\d+)/g))
      const sharedClientModule = Array.from(main.matchAll(/shared:client:(\d+)/g))
      expect(sharedServerModule.length).toBe(2)
      expect(sharedClientModule.length).toBe(2)

      // Should have 2 modules created for the shared component.
      expect(sharedServerModule[0][1]).toBe(sharedServerModule[1][1])
      expect(sharedClientModule[0][1]).toBe(sharedClientModule[1][1])
      expect(sharedServerModule[0][1]).not.toBe(sharedClientModule[0][1])
      expect(content).toContain('bar.server.js:')
    })

    test('should stick to the url without trailing /page suffix', async ({ browser }) => {
      await openPage(browser, next, '/edge/dynamic')
      const indexUrl = await browser.url()

      await openPage(browser, next, '/edge/dynamic/123', {
        waitHydration: false,
        disableCache: false,
      })

      const dynamicRouteUrl = await browser.url()
      expect(indexUrl).toBe(`${next.url}/edge/dynamic`)
      expect(dynamicRouteUrl).toBe(`${next.url}/edge/dynamic/123`)
    })

    for (const runtime of ['node', 'edge']) {
      test.describe(runtime, () => {
        test('should handle dynamic routes when URL segment matches the folder bracket syntax', async ({
          browser,
        }) => {
          await openPage(browser, next, `/${runtime}/dynamic/[id]`)
          await expect(await element(browser, 'body')).toHaveText('dynamic route [id] page')
        })
      })
    }

    // TODO: (PPR) remove once PPR is stable
    // TODO(new-dev-overlay): remove once new dev overlay is stable
    const bundledReactVersionPattern =
      process.env.__NEXT_CACHE_COMPONENTS === 'true' ? '-experimental-' : '-canary-'

    test('should not use bundled react for pages with app', async ({ browser }) => {
      const ssrPaths = ['/pages-react', '/edge-pages-react']
      const promises = ssrPaths.map(async (pathname) => {
        const resPages$ = await render$(pathname)
        const ssrPagesReactVersions = [
          await resPages$('#react').text(),
          await resPages$('#react-dom').text(),
          await resPages$('#react-dom-server').text(),
        ]

        ssrPagesReactVersions.forEach((version) => {
          expect(version).not.toMatch(bundledReactVersionPattern)
        })
      })
      await Promise.all(promises)

      const resApp$ = await render$('/app-react')
      const ssrAppReactVersions = [
        await resApp$('#react').text(),
        await resApp$('#react-dom').text(),
      ]

      ssrAppReactVersions.forEach((version) => expect(version).toMatch(bundledReactVersionPattern))

      await openPage(browser, next, '/pages-react')
      const browserPagesReactVersions = await browser.evaluate<string[]>(`
      [
        document.querySelector('#react').innerText,
        document.querySelector('#react-dom').innerText,
        document.querySelector('#react-dom-server').innerText,
      ]
    `)

      await openPage(browser, next, '/edge-pages-react', { waitHydration: false })
      const browserEdgePagesReactVersions = await browser.evaluate<string[]>(`
      [
        document.querySelector('#react').innerText,
        document.querySelector('#react-dom').innerText,
        document.querySelector('#react-dom-server').innerText,
      ]
    `)

      browserPagesReactVersions.forEach((version) => {
        expect(version).not.toMatch(bundledReactVersionPattern)
      })
      browserEdgePagesReactVersions.forEach((version) => {
        expect(version).not.toMatch(bundledReactVersionPattern)
      })
    })

    test('should use canary react for app', async ({ browser }) => {
      const resPages$ = await render$('/app-react')
      const [ssrReact, ssrReactDOM, ssrClientReact, ssrClientReactDOM, ssrClientReactDOMServer] = [
        resPages$('#react').text(),
        resPages$('#react-dom').text(),
        resPages$('#client-react').text(),
        resPages$('#client-react-dom').text(),
        resPages$('#client-react-dom-server').text(),
      ]
      expect({
        ssrReact,
        ssrReactDOM,
        ssrClientReact,
        ssrClientReactDOM,
        ssrClientReactDOMServer,
      }).toEqual({
        ssrReact: expect.stringMatching(bundledReactVersionPattern),
        ssrReactDOM: expect.stringMatching(bundledReactVersionPattern),
        ssrClientReact: expect.stringMatching(bundledReactVersionPattern),
        ssrClientReactDOM: expect.stringMatching(bundledReactVersionPattern),
        ssrClientReactDOMServer: expect.stringMatching(bundledReactVersionPattern),
      })

      await openPage(browser, next, '/app-react')
      const [
        browserReact,
        browserReactDOM,
        browserClientReact,
        browserClientReactDOM,
        browserClientReactDOMServer,
      ] = await browser.evaluate<string[]>(`
      [
        document.querySelector('#react').innerText,
        document.querySelector('#react-dom').innerText,
        document.querySelector('#client-react').innerText,
        document.querySelector('#client-react-dom').innerText,
        document.querySelector('#client-react-dom-server').innerText,
      ]
    `)
      expect({
        browserReact,
        browserReactDOM,
        browserClientReact,
        browserClientReactDOM,
        browserClientReactDOMServer,
      }).toEqual({
        browserReact: expect.stringMatching(bundledReactVersionPattern),
        browserReactDOM: expect.stringMatching(bundledReactVersionPattern),
        browserClientReact: expect.stringMatching(bundledReactVersionPattern),
        browserClientReactDOM: expect.stringMatching(bundledReactVersionPattern),
        browserClientReactDOMServer: expect.stringMatching(bundledReactVersionPattern),
      })
    })

    test('should be able to call legacy react-dom/server APIs in client components', async ({
      browser,
    }) => {
      const $ = await render$('/app-react')
      const content = $('#markup').text()
      expect(content).toBe('<div class="react-static-markup">React Static Markup</div>')

      if (isNextDev) {
        const filePath = 'app/app-react/client-react.js'
        const fileContent = await next.call<string>('readFile', filePath)
        await next.patchFile(
          filePath,
          fileContent.replace(
            `import { renderToStaticMarkup } from 'react-dom/server'`,
            `import { renderToStaticMarkup } from 'react-dom/server.browser'`
          )
        )

        await openPage(browser, next, '/app-react')
        const markupContentInBrowser = await (await element(browser, '#markup')).textContent()
        expect(markupContentInBrowser).toBe(
          '<div class="react-static-markup">React Static Markup</div>'
        )

        await next.patchFile(filePath, fileContent)
      }
    })
  }

  test('should support streaming for flight response', async () => {
    await fetch(`${next.url}/?${NEXT_RSC_UNION_QUERY}`, {
      headers: {
        [RSC_HEADER]: '1',
      },
    }).then(async (response) => {
      const result = await resolveStreamResponse(response)
      expect(result).toContain('component:index.server')
      if (isNextDev) {
        expect(result).toContain('"b":"development"')
      }
    })
  })

  test('should support partial hydration with inlined server data', async () => {
    await fetch(next.url + '/partial-hydration').then(async (response) => {
      let gotFallback = false
      let gotData = false
      let gotInlinedData = false

      await resolveStreamResponse(response, (_, result) => {
        gotInlinedData = result.includes('self.__next_f=')
        gotData = result.includes('next_streaming_data')
        if (!gotFallback) {
          gotFallback = result.includes('next_streaming_fallback')
          if (gotFallback) {
            expect(gotData).toBe(false)
            // TODO-APP: investigate the failing test
            // expect(gotInlinedData).toBe(false)
          }
        }
      })

      expect(gotFallback).toBe(true)
      expect(gotData).toBe(true)
      expect(gotInlinedData).toBe(true)
    })
  })

  test('should not apply rsc syntax checks in pages/api', async () => {
    const res = await fetch(next.url + '/api/import-test')
    expect(await res.text()).toBe('Hello from import-test.js')
  })

  // disable this flaky test
  test.skip('should support partial hydration with inlined server data in browser', async ({
    browser,
  }) => {
    // Should end up with "next_streaming_data".
    await openPage(browser, next, '/partial-hydration', {
      waitHydration: false,
    })
    const content = await browser.evaluate(`window.document.body.innerText`)
    expect(content).toContain('next_streaming_data')

    // Should support partial hydration: the boundary should still be pending
    // while another part is hydrated already.
    expect(await browser.evaluate(`window.partial_hydration_suspense_result`)).toBe(
      'next_streaming_fallback'
    )
    expect(await browser.evaluate(`window.partial_hydration_counter_result`)).toBe('count: 1')
  })

  if (process.env.NEXT_TEST_MODE === 'start') {
    test('should generate edge SSR manifests for Node.js', async () => {
      const requiredServerFiles = JSON.parse(
        await next.call<string>('readFile', `${distDir}/required-server-files.json`)
      ).files

      const files = ['middleware-build-manifest.js', 'middleware-manifest.json']

      let promises = files.map(async (file) => {
        expect(await next.call('hasFile', path.join(`${distDir}/server`, file))).toBe(true)
      })
      await Promise.all(promises)

      promises = requiredServerFiles.map(async (file: string) => {
        expect(await next.call('hasFile', file)).toBe(true)
      })
      await Promise.all(promises)
    })
  }
})
