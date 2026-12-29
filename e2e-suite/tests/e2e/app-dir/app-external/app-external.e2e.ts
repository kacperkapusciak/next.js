// Ported from test/e2e/app-dir/app-external/app-external.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { computedCss } from '../../../../support/page.ts'

async function readText(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

async function resolveStreamResponse(response: Response) {
  let result = ''

  const decoder = new TextDecoder()
  for await (const chunk of response.body!) {
    result += decoder.decode(chunk, { stream: true })
  }
  result += decoder.decode()
  return result
}

test.describe('app dir - external dependency', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-external/app-external.test.ts',
    setup: {
      dependencies: {
        swr: '2.2.5',
        undici: '6.21.0',
      },
      packageJson: {
        scripts: {
          build: 'next build',
          dev: 'next dev',
          start: 'next start',
        },
      },
      installCommand: 'pnpm i',
      startCommand: isNextDev ? 'pnpm dev' : 'pnpm start',
      buildCommand: 'pnpm build',
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (pathname: string) => (await fetch(next.url + pathname)).text()

  test('should be able to opt-out 3rd party packages being bundled in server components', async () => {
    await fetch(next.url + '/react-server/optout').then(async (response) => {
      const result = await resolveStreamResponse(response)
      expect(result).toContain('Server: index.default')
      expect(result).toContain('Server subpath: subpath.default')
      expect(result).toContain('Client: index.default')
      expect(result).toContain('Client subpath: subpath.default')
      expect(result).not.toContain('opt-out-react-version: 18.3.0-canary')
    })
  })

  test('should handle external async module libraries correctly', async ({ browser }) => {
    const clientHtml = await render('/external-imports/client')
    const serverHtml = await render('/external-imports/server')
    const sharedHtml = await render('/shared-esm-dep')

    await openPage(browser, next, '/external-imports/client')
    const browserClientText = await readText(browser, '#content')

    function containClientContent(content: string | null) {
      expect(content).toContain('module type:esm-export')
      expect(content).toContain('export named:named')
      expect(content).toContain('export value:123')
      expect(content).toContain('export array:4,5,6')
      expect(content).toContain('export object:{x:1}')
      expect(content).toContain('swr-state')
    }

    containClientContent(clientHtml)
    containClientContent(browserClientText)

    // support esm module imports on server side, and indirect imports from shared components
    expect(serverHtml).toContain('pure-esm-module')
    expect(sharedHtml).toContain('node_modules instance from client module pure-esm-module')
  })

  test('should transpile specific external packages with the `transpilePackages` option', async () => {
    const clientHtml = await render('/external-imports/client')
    expect(clientHtml).toContain('transpilePackages:5')
  })

  test('should resolve the subset react in server components based on the react-server condition', async () => {
    await fetch(next.url + '/react-server').then(async (response) => {
      const result = await resolveStreamResponse(response)
      expect(result).toContain('Server: <!-- -->subset')
      expect(result).toContain('Client: <!-- -->full')
    })
  })

  test('should resolve 3rd party package exports based on the react-server condition', async () => {
    const $ = cheerio.load(await render('/react-server/3rd-party-package'))

    const result = $('body').text()

    // Package should be resolved based on the react-server condition,
    // as well as package's internal & external dependencies.
    expect(result).toContain('Server: index.react-server:react.subset:dep.server')
    expect(result).toContain('Client: index.default:react.full:dep.default')

    // Subpath exports should be resolved based on the condition too.
    expect(result).toContain('Server subpath: subpath.react-server')
    expect(result).toContain('Client subpath: subpath.default')

    // Prefer `module` field for isomorphic packages.
    expect($('#main-field').text()).toContain('server-module-field:module')
  })

  test('should correctly collect global css imports and mark them as side effects', async () => {
    await fetch(next.url + '/css/a').then(async (response) => {
      const result = await resolveStreamResponse(response)

      // It should include the global CSS import
      expect(result).toMatch(/\.css/)
    })
  })

  test('should handle external css modules', async ({ browser }) => {
    await openPage(browser, next, '/css/modules')

    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
  })

  test('should use the same export type for packages in both ssr and client', async ({
    browser,
  }) => {
    await openPage(browser, next, '/client-dep')
    expect(await browser.evaluate(() => document.body.innerText)).toBe('hello')
  })

  test('should handle external css modules in pages', async ({ browser }) => {
    await openPage(browser, next, '/test-pages')

    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, 'h1', 'color')).toBe('rgb(255, 0, 0)')
  })

  test('should handle external next/font', async ({ browser }) => {
    await openPage(browser, next, '/font')

    await browser.locator('p').first().waitFor({ timeout: 5_000 })
    expect(await computedCss(browser, 'p', 'font-family')).toMatch(/^myFont, "myFont Fallback"$/)
  })

  test('should not apply swc optimizer transform for external packages in browser layer in web worker', async ({
    browser,
  }) => {
    await openPage(browser, next, '/browser')
    expect(await readText(browser, '#worker-state')).toBe('default')

    const button = browser.locator('button').first()
    await button.waitFor({ timeout: 5_000 })
    await button.click()

    const workerState = browser.locator('#worker-state').first()
    await workerState.waitFor({ timeout: 5_000 })
    await expect(workerState).toHaveText('worker.js:browser-module/other', { timeout: 3_000 })
  })

  test.describe('react in external esm packages', () => {
    test('should use the same react in client app', async () => {
      const html = await render('/esm/client')

      const v1 = html.match(/App React Version: ([^<]+)</)![1]
      const v2 = html.match(/External React Version: ([^<]+)</)![1]
      expect(v1).toBe(v2)

      // Should work with both esm and cjs imports
      expect(html).toContain('CJS-ESM Compat package: cjs-esm-compat/index.mjs')
      expect(html).toContain('CJS package: cjs-lib')
      expect(html).toContain('Nested imports: nested-import:esm:cjs-esm-compat/index.mjs')
    })

    test('should use the same react in server app', async () => {
      const html = await render('/esm/server')

      const v1 = html.match(/App React Version: ([^<]+)</)![1]
      const v2 = html.match(/External React Version: ([^<]+)</)![1]
      expect(v1).toBe(v2)

      // Should work with both esm and cjs imports
      expect(html).toContain('CJS-ESM Compat package: cjs-esm-compat/index.mjs')
      expect(html).toContain('CJS package: cjs-lib')
    })

    test('should use the same react in edge server app', async () => {
      const html = await render('/esm/edge-server')

      const v1 = html.match(/App React Version: ([^<]+)</)![1]
      const v2 = html.match(/External React Version: ([^<]+)</)![1]
      expect(v1).toBe(v2)

      // Should work with both esm and cjs imports
      expect(html).toContain('CJS-ESM Compat package: cjs-esm-compat/index.mjs')
      expect(html).toContain('CJS package: cjs-lib')
    })

    test('should use the same react in pages', async () => {
      const html = await render('/test-pages-esm')

      const v1 = html.match(/App React Version: ([^<]+)</)![1]
      const v2 = html.match(/External React Version: ([^<]+)</)![1]
      expect(v1).toBe(v2)
    })

    test('should support namespace import with ESM packages', async () => {
      const $ = cheerio.load(await render('/esm/react-namespace-import'))
      expect($('#namespace-import-esm').text()).toBe('namespace-import:esm')
    })

    test('should apply serverExternalPackages inside of node_modules', async () => {
      const html = await render('/transitive-external')
      expect(html).toContain('transitive loaded a')
    })
  })

  test.describe('mixed syntax external modules', () => {
    test('should handle mixed module with next/dynamic', async ({ browser }) => {
      await openPage(browser, next, '/mixed/dynamic')
      expect(await readText(browser, '#component')).toContain('mixed-syntax-esm')
    })

    test('should handle mixed module in server and client components', async () => {
      const $ = cheerio.load(await render('/mixed/import'))
      expect($('#server').text()).toContain('server:mixed-syntax-esm')
      expect($('#client').text()).toContain('client:mixed-syntax-esm')
      expect($('#relative-mixed').text()).toContain('relative-mixed-syntax-esm')
    })
  })

  test('should emit cjs helpers for external cjs modules when compiled', async ({ browser }) => {
    const $ = cheerio.load(await render('/cjs/client'))
    expect($('#private-prop').text()).toBe('prop')
    expect($('#transpile-cjs-lib').text()).toBe('transpile-cjs-lib')

    await openPage(browser, next, '/cjs/client')
    await overlay(browser).waitForNoRedbox()
  })

  test('should export client module references in esm', async () => {
    const html = await render('/esm-client-ref')
    expect(html).toContain('hello')
  })

  test('should support client module references with SSR-only ESM externals', async () => {
    const html = await render('/esm-client-ref-external')
    expect(html).toContain('client external-pure-esm-lib')
  })

  test('should support exporting multiple star re-exports', async () => {
    const html = await render('/wildcard')
    expect(html).toContain('Foo')
  })

  test('should have proper tree-shaking for known modules in CJS', async () => {
    const html = await render('/cjs/server')
    expect(html).toContain('resolve response')

    const outputFile = await next.call<string>(
      'readFile',
      `${isNextDev ? '.next/dev' : '.next'}/server/app/cjs/server/page.js`
    )
    expect(outputFile).not.toContain('image-response')
  })

  test('should use the same async storages if imported directly', async () => {
    const html = await render('/async-storage')
    expect(html).toContain('success')
  })

  test.describe('server actions', () => {
    test('should prefer to resolve esm over cjs for bundling optout packages', async ({
      browser,
    }) => {
      await openPage(browser, next, '/optout/action')
      expect(await readText(browser, '#dual-pkg-outout p')).toBe('initial')

      const button = browser.locator('#dual-pkg-outout button').first()
      await button.waitFor({ timeout: 5_000 })
      await button.click()
      await expect(browser.locator('#dual-pkg-outout p').first()).toHaveText(
        'dual-pkg-optout:mjs',
        { timeout: 30_000 }
      )
    })

    test('should compile server actions from node_modules in client components', async ({
      browser,
    }) => {
      // before action there's no action log
      expect(await next.get<string>('cliOutput')).not.toContain('action-log:server:action1')
      await openPage(browser, next, '/action/client')
      const action = browser.locator('#action').first()
      await action.waitFor({ timeout: 5_000 })
      await action.click()

      await expect
        .poll(() => next.get<string>('cliOutput'), { timeout: 30_000 })
        .toContain('action-log:server:action1')
    })
  })

  test.describe('app route', () => {
    test('should resolve next/server api from external esm package', async () => {
      const res = await fetch(next.url + '/app-routes')
      const text = await res.text()
      expect(res.status).toBe(200)
      expect(text).toBe('get route')
    })
  })
})
