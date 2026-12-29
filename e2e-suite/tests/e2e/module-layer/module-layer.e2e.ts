// Ported from test/e2e/module-layer/module-layer.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

test.describe('module layer', () => {
  const next = createNextApp({ source: 'test/e2e/module-layer/module-layer.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  function runTests() {
    const routes = [
      // app client components pages
      '/app/client',
      '/app/client-edge',
      // app sever components pages
      '/app/server',
      '/app/server-edge',
      // app routes
      '/app/route',
      '/app/route-edge',
      // pages/api
      '/api/default',
      '/api/default-edge',
      '/api/server-only',
      '/api/server-only-edge',
      '/api/mixed',
    ]

    for (const route of routes) {
      test(`should render routes marked with restriction marks without errors ${route}`, async () => {
        const { status } = await fetch(next.url + route)
        expect([route, status]).toEqual([route, 200])
      })
    }

    test('should render installed react-server condition for middleware', async () => {
      const json = await fetch(next.url + '/middleware').then((res) => res.json() as any)
      expect(json.React).toContain('version') // basic react-server export
      expect(json.React).not.toContain('useEffect') // no client api export
    })

    // This is for backward compatibility, don't change react usage in existing pages/api
    test('should contain client react exports for pages api', async () => {
      async function verifyReactExports(route: string, isEdge: boolean) {
        const json = await fetch(next.url + route).then((res) => res.json() as any)
        // contain all react-server and default condition exports
        expect(json.React).toContain('version')
        expect(json.React).toContain('useEffect')

        // contain react-dom-server default condition exports
        expect(json.ReactDomServer).toContain('version')
        expect(json.ReactDomServer).toContain('renderToString')
        expect(json.ReactDomServer).toContain('renderToStaticMarkup')
        if (isEdge) {
          expect(json.ReactDomServer).toContain('renderToReadableStream')
        } else if (process.env.NEXT_TEST_MODE === 'deploy') {
          // Deploy mode can expose either server stream API depending on runtime
          // and bundling path, so accept both for non-edge pages/api coverage.
          expect(
            json.ReactDomServer.some(
              (name: string) =>
                name === 'renderToPipeableStream' || name === 'renderToReadableStream'
            )
          ).toBe(true)
        } else {
          expect(json.ReactDomServer).toContain('renderToPipeableStream')
        }
      }

      await verifyReactExports('/api/default', false)
      await verifyReactExports('/api/default-edge', true)
      await verifyReactExports('/api/server-only', false)
      await verifyReactExports('/api/server-only-edge', true)
    })

    if (!isNextDev) {
      test('should log the build info properly', async () => {
        const cliOutput = await next.get<string>('cliOutput')
        expect(cliOutput).toContain('Middleware')

        const functionsManifest = JSON.parse(
          await next.call<string>('readFile', '.next/server/functions-config-manifest.json')
        )
        for (const key of [
          '/app/route-edge',
          '/api/default-edge',
          '/api/server-only-edge',
          '/app/client-edge',
          '/app/server-edge',
        ]) {
          expect(Object.keys(functionsManifest.functions)).toContain(key)
        }
        const pagesManifest = JSON.parse(
          await next.call<string>('readFile', '.next/server/pages-manifest.json')
        )
        const middlewareManifest = JSON.parse(
          await next.call<string>('readFile', '.next/server/middleware-manifest.json')
        )
        expect(middlewareManifest.middleware).toBeTruthy()
        for (const key of ['/api/default-edge', '/pages-ssr', '/api/default', '/api/server-only']) {
          expect(Object.keys(pagesManifest)).toContain(key)
        }
      })
    }
  }

  if (isNextDev) {
    test.describe('client packages in middleware', () => {
      test('should error when import server packages in middleware', async ({ browser }) => {
        await openPage(browser, next, '/')

        await next.patchFile(
          'middleware.js',
          (c) =>
            c!
              .replace("import 'server-only'", "// import 'server-only'")
              .replace("// import './lib/mixed-lib'", "import './lib/mixed-lib'"),
          async () => {
            await expect(async () => {
              await overlay(browser).waitForRedbox()
              const source = await overlay(browser).getRedboxSource()
              expect(source).toContain(
                `You're importing a component that imports client-only. It only works in a Client Component but none of its parents are marked with "use client"`
              )
              // 3 s of retries on top of the 5 s that `waitForRedbox` waits.
            }).toPass({ timeout: 8_000 })
          }
        )

        await overlay(browser).waitForNoRedbox()
      })
    })
  }

  test.describe('with server-only in server targets', () => {
    runTests()
  })
})
