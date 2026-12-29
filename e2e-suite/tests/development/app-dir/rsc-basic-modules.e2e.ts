// Ported from test/development/app-dir/rsc-basic-modules.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { element } from '../../e2e/app-dir/element.util.ts'

test.describe('app dir - rsc basics', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/rsc-basic-modules.test.ts',
    setup: {
      files: fileRef('../../e2e/app-dir/rsc-basic'),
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

  const render$ = async (pathname: string) =>
    cheerio.load(await (await fetch(next.url + pathname)).text())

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
    const ssrAppReactVersions = [await resApp$('#react').text(), await resApp$('#react-dom').text()]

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
})
