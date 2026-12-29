// Ported from test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports.util.ts
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

type AsyncImportTestGroup = 'server' | 'client-and-route-handler' | 'outside-render'

export function registerBundledAsyncImportTests(source: string, group?: AsyncImportTestGroup) {
  const next = createNextApp({ source, setup: { files: fileRef('bundled') } })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!group && !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy') {
    test('does not cause any routes to become (partially) dynamic', async () => {
      const prerenderManifest = JSON.parse(
        await next.call<string>('readFile', '.next/prerender-manifest.json')
      )

      // For the purpose of this test we don't consider an incomplete shell.
      const prerenderedRoutes = Object.keys(prerenderManifest.routes)
        .sort()
        .filter((route) => {
          const filename = route.replace(/^\//, '').replace(/^$/, 'index')
          try {
            return readFileSync(
              path.join(next.testDir, `.next/server/app/${filename}.html`),
              'utf8'
            ).endsWith('</html>')
          } catch (err) {
            if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
              // the route was prerendered, but we didn't find a HTML file for it.
              // this means it must be a GET route handler, not a page
              return true
            } else {
              throw err
            }
          }
        })

      await expectInlineSnapshot(
        prerenderedRoutes,
        `
       [
         "/_global-error",
         "/_not-found",
         "/inside-render/client/async-module",
         "/inside-render/client/sync-module",
         "/inside-render/route-handler/async-module",
         "/inside-render/route-handler/sync-module",
         "/inside-render/server/async-module",
         "/inside-render/server/from-node-modules/cjs/sync-module",
         "/inside-render/server/from-node-modules/esm/async-module",
         "/inside-render/server/from-node-modules/esm/sync-module",
         "/inside-render/server/sync-module",
         "/not-instrumented/middleware",
         "/outside-of-render/client/async-module",
         "/outside-of-render/client/sync-module",
         "/outside-of-render/server/async-module",
         "/outside-of-render/server/sync-module",
       ]
      `
      )
    })
  }

  const testPage = async (browser: Browser, href: string) => {
    await openPage(browser, next, href)
    // A dev reload can replace the document while the first body read is pending.
    const body = browser.locator('body')
    await body.waitFor({ timeout: 5_000 })
    await expect(body).toHaveText('hello', { timeout: 3_000 })
    if (isNextDev) {
      // we shouldn't get any errors from `spawnDynamicValidationInDev`
      // The check waits 5 s, so the source's 3 s `retry` never ran it twice.
      await overlay(browser).waitForNoRedbox()
    }
  }

  if (!group || group === 'server') {
    test.describe('inside a server component', () => {
      test('import of a sync module', async ({ browser }) => {
        await testPage(browser, '/inside-render/server/sync-module')
      })

      test('import of module with top-level-await', async ({ browser }) => {
        await testPage(browser, '/inside-render/server/async-module')
      })

      test.describe('dynamic import in node_modules', () => {
        test.describe('in an ESM package', () => {
          test('import of a sync module', async ({ browser }) => {
            await testPage(browser, '/inside-render/server/from-node-modules/esm/sync-module')
          })

          test('import of module with top-level-await', async ({ browser }) => {
            await testPage(browser, '/inside-render/server/from-node-modules/esm/async-module')
          })
        })

        test.describe('in a CJS package', () => {
          // CJS can't do top-level-await, so we're only testing sync modules
          test('import of a sync module', async ({ browser }) => {
            await testPage(browser, '/inside-render/server/from-node-modules/cjs/sync-module')
          })
        })
      })
    })
  }

  if (!group || group === 'client-and-route-handler') {
    test.describe('inside a client component', () => {
      test('import of a sync module', async ({ browser }) => {
        await testPage(browser, '/inside-render/client/sync-module')
      })

      test('import of module with top-level-await', async ({ browser }) => {
        await testPage(browser, '/inside-render/client/async-module')
      })
    })

    test.describe('inside a GET route handler', () => {
      test('import of a sync module', async () => {
        const result = await fetch(next.url + '/inside-render/route-handler/sync-module').then(
          (res) => res.text()
        )
        expect(result).toBe('hello')
      })

      test('import of module with top-level-await', async () => {
        const result = await fetch(next.url + '/inside-render/route-handler/async-module').then(
          (res) => res.text()
        )
        expect(result).toBe('hello')
      })
    })
  }

  if (!group || group === 'outside-render') {
    test.describe('outside of render', () => {
      test.describe('server', () => {
        test('import of a sync module', async ({ browser }) => {
          await testPage(browser, '/outside-of-render/server/sync-module')
        })

        test('import of module with top-level-await', async ({ browser }) => {
          await testPage(browser, '/outside-of-render/server/async-module')
        })
      })

      test.describe('client', () => {
        test('import of a sync module', async ({ browser }) => {
          await testPage(browser, '/outside-of-render/client/sync-module')
        })

        test('import of module with top-level-await', async ({ browser }) => {
          await testPage(browser, '/outside-of-render/client/async-module')
        })
      })
    })

    test.describe('are not instrumented in edge', () => {
      test('middleware', async ({ browser }) => {
        // indirectly tests the behavior of middleware by rendering a page which the middleware matches
        await testPage(browser, '/not-instrumented/middleware')
      })
    })
  }
}
