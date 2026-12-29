// Ported from test/e2e/app-dir/cache-components/cache-components.test.ts
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { computeCacheBustingSearchParam } = await loadRepoHelper<
  typeof import('../../../../../packages/next/dist/shared/lib/router/utils/cache-busting-search-param.js')
>('packages/next/dist/shared/lib/router/utils/cache-busting-search-param.js')
const { fetchViaHTTP, findPort } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const require = createRequire(import.meta.url)
const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

test.describe('cache-components', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/cache-components/cache-components.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function render$(pathname: string) {
    return cheerio.load(await (await fetch(next.url + pathname)).text())
  }

  test('should not have route specific errors', async () => {
    expect(await next.get<string>('cliOutput')).not.toContain('Error: Route "/')
    expect(await next.get<string>('cliOutput')).not.toContain('Error occurred prerendering page')
  })

  if (isNextDev) {
    test('should not log not-found errors', async ({ browser }) => {
      const cliOutputLength = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/cases/not-found')
      const cliOutput = (await next.get<string>('cliOutput')).slice(cliOutputLength)
      expect(cliOutput).not.toContain('Error: NEXT_HTTP_ERROR_FALLBACK;404')
      expect(cliOutput).not.toContain('unhandledRejection')
    })
  } else {
    test('should not warn about potential memory leak for even listeners on AbortSignal', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain('MaxListenersExceededWarning')
    })
  }

  test('should prerender fully static pages', async () => {
    let $ = await render$('/cases/static')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }

    $ = await render$('/cases/static_async')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }
  })

  test('should prerender static not-found pages', async ({ browser }) => {
    // Using `browser` instead of `render$` because error pages must be hydrated
    // apparently.
    await openPage(browser, next, '/cases/not-found')

    if (isNextDev) {
      await expect(browser.locator('#layout:visible').first()).toHaveText('at runtime')
      await expect(browser.locator('#page:visible').first()).toHaveText('at runtime')
    } else {
      await expect(browser.locator('#layout:visible').first()).toHaveText('at buildtime')
      await expect(browser.locator('#page:visible').first()).toHaveText('at buildtime')
    }
  })

  test('should render not-found with Suspense in layout without connection errors', async ({
    browser,
  }) => {
    await openPage(browser, next, '/cases/not-found-suspense')

    // The custom not-found component should render
    await expect(browser.locator('#not-found-text:visible').first()).toHaveText(
      'Custom 404 - Not Found'
    )

    // The async Suspense content in the layout should also render
    await expect(browser.locator('#async-data:visible').first()).toHaveText('Async Data Loaded')
  })

  test('should prerender pages that render in a microtask', async () => {
    let $ = await render$('/cases/microtask')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }

    $ = await render$('/cases/microtask_deep_tree')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }
  })

  test('should prerender pages that await an immediate scheduled after a nextTick', async () => {
    const $ = await render$('/cases/microtask_next_tick_immediate/example')
    if (isNextDev) {
      expect($('#inner').text()).toBe('at runtime')
    } else {
      expect($('#inner').text()).toBe('at buildtime')
    }
  })

  test('should partially prerender pages that take longer than a task to render', async () => {
    let $ = await render$('/cases/task')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      // The inner slot is computed during the prerender but is hidden
      // it gets revealed when the resume happens
      expect($('#inner').text()).toBe('at buildtime')
    }
  })

  test('should prerender pages that only use cached fetches', async () => {
    const $ = await render$('/cases/fetch_cached')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }
  })

  test('should partially prerender pages that use at least one fetch without cache', async () => {
    let $ = await render$('/cases/fetch_mixed')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      expect($('#inner').text()).toBe('at buildtime')
    }
  })

  test('should prerender pages that only use cached (unstable_cache) IO', async () => {
    const $ = await render$('/cases/io_cached')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }
  })

  test('should prerender pages that only use cached ("use cache") IO', async () => {
    const $ = await render$('/cases/use_cache_cached')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }
  })

  test('should prerender pages that cached the whole page', async () => {
    const $ = await render$('/cases/full_cached')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
    }
  })

  test('should partially prerender pages that do any uncached IO', async () => {
    let $ = await render$('/cases/io_mixed')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      expect($('#inner').text()).toBe('at buildtime')
    }
  })

  test('should partially prerender pages that do any uncached IO (use cache)', async () => {
    let $ = await render$('/cases/use_cache_mixed')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      expect($('#inner').text()).toBe('at buildtime')
    }
  })

  test('should partially prerender pages that use `cookies()`', async () => {
    let $ = await render$('/cases/dynamic_api_cookies')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
      expect($('#value').text()).toBe('hello')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      expect($('#inner').text()).toBe('at buildtime')
      expect($('#value').text()).toBe('hello')
    }
  })

  test('should partially prerender pages that use `headers()`', async () => {
    let $ = await render$('/cases/dynamic_api_headers')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
      expect($('#value').text()).toBe('hello')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      expect($('#inner').text()).toBe('at buildtime')
      expect($('#value').text()).toBe('hello')
    }
  })

  test('should fully prerender pages that use `unstable_noStore()`', async () => {
    let $ = await render$('/cases/dynamic_api_no_store')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      expect($('#inner').text()).toBe('at buildtime')
    }
  })

  test('should partially prerender pages that use `searchParams` in Server Components', async () => {
    let $ = await render$('/cases/dynamic_api_search_params_server?sentinel=my+sentinel')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
      expect($('#value').text()).toBe('my sentinel')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      expect($('#inner').text()).toBe('at buildtime')
      expect($('#value').text()).toBe('my sentinel')
    }
  })

  test('should partially prerender pages that use `searchParams` in Client Components', async () => {
    let $ = await render$('/cases/dynamic_api_search_params_client?sentinel=my+sentinel')
    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      expect($('#inner').text()).toBe('at runtime')
      expect($('#value').text()).toBe('my sentinel')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      // The second component renders before the first one aborts so we end up
      // capturing the static value during buildtime
      expect($('#inner').text()).toBe('at buildtime')
      // Since there was no dynamic data access on this page, the search params
      // are completely ommitted from the HTML document and filled in by
      // the client
      expect($('#value').text()).toBe('')
      expect($('#fallback-component-one-').text()).toBe('loading...')
    }
  })

  test('can prerender pages with parallel routes that are static', async () => {
    const $ = await render$('/cases/parallel/static')

    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page-slot').text()).toBe('at runtime')
      expect($('#page-children').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page-slot').text()).toBe('at buildtime')
      expect($('#page-children').text()).toBe('at buildtime')
    }
  })

  test('can prerender pages with parallel routes that resolve in a microtask', async () => {
    const $ = await render$('/cases/parallel/microtask')

    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page-slot').text()).toBe('at runtime')
      expect($('#page-children').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page-slot').text()).toBe('at buildtime')
      expect($('#page-children').text()).toBe('at buildtime')
    }
  })

  test('does not prerender pages with parallel routes that resolve in a task', async () => {
    const $ = await render$('/cases/parallel/task')

    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page-slot').text()).toBe('at runtime')
      expect($('#page-children').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page-slot').text()).toBe('at runtime')
      expect($('#page-children').text()).toBe('at buildtime')
    }
  })

  test('does not prerender pages with parallel routes that uses a dynamic API', async () => {
    let $ = await render$('/cases/parallel/no-store')

    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page-slot').text()).toBe('at runtime')
      expect($('#page-children').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page-slot').text()).toBe('at buildtime')
      expect($('#page-children').text()).toBe('at buildtime')
    }

    $ = await render$('/cases/parallel/cookies')

    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page-slot').text()).toBe('at runtime')
      expect($('#page-children').text()).toBe('at runtime')
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page-slot').text()).toBe('at runtime')
      expect($('#page-children').text()).toBe('at buildtime')
    }
  })

  if (isNextStart) {
    test('should ignore late setHeader calls for direct RSC handlers after headers are sent', async () => {
      const pageModulePath = path.join(
        next.testDir,
        '.next',
        'server',
        'app',
        'cases',
        'static',
        'page.js'
      )
      const previousCwd = process.cwd()
      const port = await findPort()
      let server: http.Server | undefined
      let handlerError: unknown
      let lateHeaderAttempted = false
      let lateHeaderError: unknown
      let resolveHandled: (() => void) | undefined
      const handled = new Promise<void>((resolve) => {
        resolveHandled = resolve
      })

      try {
        process.chdir(next.testDir)

        // Sets the global `AsyncLocalStorage` that a page module expects when it loads.
        createRequire(pageModulePath)('next/dist/server/node-environment-baseline')

        const { handler } = require(pageModulePath) as {
          handler: (
            req: http.IncomingMessage,
            res: http.ServerResponse,
            ctx: {
              requestMeta?: Record<string, unknown>
              waitUntil?: (promise: Promise<void>) => void
            }
          ) => Promise<void>
        }

        server = http.createServer(async (req, res) => {
          const originalWriteHead = res.writeHead.bind(res)
          res.writeHead = ((...args: Parameters<typeof originalWriteHead>) => {
            const result = originalWriteHead(...args)

            if (!lateHeaderAttempted) {
              lateHeaderAttempted = true

              try {
                res.setHeader('x-test-late', '1')
              } catch (error) {
                lateHeaderError = error
              }
            }

            return result
          }) as typeof res.writeHead

          try {
            await handler(req, res, {
              waitUntil: () => {},
              requestMeta: {
                initURL: `https://localhost:${port}${req.url ?? '/'}`,
                minimalMode: true,
                relativeProjectDir: '.',
              },
            })
          } catch (error) {
            handlerError = error

            if (!res.writableEnded) {
              if (!res.headersSent) {
                res.statusCode = 500
              }
              res.end()
            }
          } finally {
            resolveHandled?.()
          }
        })

        await new Promise<void>((resolve, reject) => {
          server!.listen(port, () => {
            resolve()
          })
          server!.once('error', reject)
        })

        const stateTree = JSON.stringify(['', {}])
        const requestUrl = new URL('/cases/static', `http://localhost:${port}`)
        const cacheBustingParam = await computeCacheBustingSearchParam(
          undefined,
          undefined,
          stateTree,
          undefined
        )

        if (cacheBustingParam) {
          requestUrl.searchParams.set('_rsc', cacheBustingParam)
        }

        const res = await fetchViaHTTP(port, requestUrl.pathname + requestUrl.search, undefined, {
          headers: {
            rsc: '1',
            'next-router-state-tree': stateTree,
          },
          redirect: 'manual',
        })
        const flight = await res.text()

        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toContain('text/x-component')
        await handled

        expect(handlerError).toBeUndefined()
        expect(lateHeaderAttempted).toBe(true)
        expect(lateHeaderError).toBeUndefined()
        expect(flight.length).toBeGreaterThan(0)
      } finally {
        process.chdir(previousCwd)

        if (server) {
          await new Promise<void>((resolve, reject) => {
            server!.close((error) => {
              if (error) {
                reject(error)
                return
              }

              resolve()
            })
          })
        }
      }
    })
  }

  test('should not resume when client components are dynamic but the RSC render was static', async ({
    browser,
  }) => {
    let html = await (await fetch(next.url + '/cases/static-rsc-dynamic-client')).text()
    const $ = cheerio.load(html)

    // Confirm the HTML document was sent completely
    expect(html).toContain('</body></html>')

    if (isNextDev) {
      expect($('#layout').text()).toBe('at runtime')
      expect($('#page').text()).toBe('at runtime')
      // In dev we SSR the time
      expect($('#time').length).toBe(1)
    } else {
      expect($('#layout').text()).toBe('at buildtime')
      expect($('#page').text()).toBe('at buildtime')
      // Confirm the time span is not part of the completed HTML document
      expect($('#time').length).toBe(0)
    }

    await openPage(browser, next, '/cases/static-rsc-dynamic-client')

    const now = new Date()

    if (isNextDev) {
      await expect(browser.locator('#layout:visible').first()).toHaveText('at runtime')
      await expect(browser.locator('#page:visible').first()).toHaveText('at runtime')
      // Assert that we rendered a time within the last couple seconds.
      const time = browser.locator('#time')
      await time.waitFor({ timeout: 10_000 })
      const inPageDate = new Date((await time.textContent())!)
      expect(inPageDate.getTime() - now.getTime()).toBeLessThan(2000)
    } else {
      await expect(browser.locator('#layout:visible').first()).toHaveText('at buildtime')
      await expect(browser.locator('#page:visible').first()).toHaveText('at buildtime')
      // Assert that we rendered a time within the last 2 seconds.
      const time = browser.locator('#time')
      await time.waitFor({ timeout: 10_000 })
      const inPageDate = new Date((await time.textContent())!)
      expect(inPageDate.getTime() - now.getTime()).toBeLessThan(2000)
    }
  })
})
