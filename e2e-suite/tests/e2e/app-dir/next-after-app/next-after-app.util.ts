import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createSandbox, loadRepoHelper } from '../../../../support/overlay.ts'
import { retry } from '../../element-reads.util.ts'
import { click, hasElement, readText, visible } from '../browser-steps.util.ts'

// Ports `test/e2e/app-dir/next-after-app-test-utils.ts`.

// `next/experimental/testmode/proxy`, which only the repo root can resolve.
const { createProxyServer } = await loadRepoHelper<
  typeof import('../../../../../packages/next/dist/experimental/testmode/proxy/index.js')
>('packages/next/experimental/testmode/proxy.js')

type Runtime = 'nodejs' | 'edge'

const isRspack = Boolean(process.env.NEXT_RSPACK)

/** `readCliLogs()` of the fixture's `utils/log.js`. */
const readCliLogs = (output: string): unknown[] =>
  output.split('\n').flatMap((line) => {
    const match = line.match(/^<test-log>(?<value>.+?)<\/test-log>$/)
    return match ? [JSON.parse(match.groups!.value)].filter(Boolean) : []
  })

export function setupNextAfterTests(source: string, runtime: Runtime, skipStart = false) {
  const next = createNextApp({ source, setup: { skipStart } })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const pathPrefix = '/' + runtime

  let currentCliOutputIndex = 0

  const getCliOutput = () => next.get<string>('cliOutput')

  const resetLogIsolation = () => {
    currentCliOutputIndex = 0
  }

  const getLogs = async () => {
    const cliOutput = await getCliOutput()
    if (cliOutput.length < currentCliOutputIndex) {
      // cliOutput shrank since we started the test, so something (like a `sandbox`) reset the logs
      currentCliOutputIndex = 0
    }
    return readCliLogs(cliOutput.slice(currentCliOutputIndex))
  }

  test.beforeEach(async () => {
    currentCliOutputIndex = (await getCliOutput()).length
  })

  return { next, pathPrefix, getCliOutput, getLogs, resetLogIsolation }
}

export function registerNextAfterTests(source: string, runtime: Runtime) {
  const context = setupNextAfterTests(source, runtime)
  const { next, pathPrefix, getCliOutput, getLogs } = context

  test('runs in dynamic pages', async () => {
    const response = await fetch(next.url + pathPrefix + '/123/dynamic')
    expect(response.status).toBe(200)
    await retry(async () => {
      expect(await getLogs()).toContain({ source: '[layout] /[id]' })
      expect(await getLogs()).toContain({
        source: '[page] /[id]/dynamic',
        value: '123',
        assertions: {
          'cache() works in after()': true,
        },
      })
    })
  })

  test('runs in dynamic route handlers', async () => {
    const res = await fetch(next.url + pathPrefix + '/route')
    expect(res.status).toBe(200)
    await retry(async () => {
      expect(await getLogs()).toContain({ source: '[route handler] /route' })
    })
  })

  test('runs when route response validation fails', async () => {
    const response = await fetch(next.url + pathPrefix + '/route-error')
    expect(response.status).toBe(500)
    await retry(async () => {
      expect(await getLogs()).toContain({
        source: '[route handler] /route-error',
      })
    })
  })

  test('runs in server actions', async ({ browser }) => {
    await openPage(browser, next, pathPrefix + '/123/with-action')
    expect(await getLogs()).toContain({
      source: '[layout] /[id]',
    })
    await click(browser, 'button[type="submit"]')

    await retry(async () => {
      expect(await getLogs()).toContain({
        source: '[action] /[id]/with-action',
        value: '123',
        assertions: {
          // cache() does not currently work in actions, and after() shouldn't affect that
          'cache() works in after()': false,
        },
      })
    })
    // TODO: server seems to close before the response fully returns?
  })

  test('runs callbacks from nested after calls', async ({ browser }) => {
    await openPage(browser, next, pathPrefix + '/nested-after')

    await retry(async () => {
      for (const id of [1, 2, 3]) {
        expect(await getLogs()).toContain({
          source: `[page] /nested-after (after #${id})`,
          assertions: {
            'cache() works in after()': true,
          },
        })
      }
    })
  })

  test('runs callbacks from nested after calls that happened within a slow promise', async ({
    browser,
  }) => {
    await openPage(browser, next, pathPrefix + '/nested-after-from-slow-promise')

    await retry(async () => {
      expect(await getLogs()).toContain({
        source: `[page] /nested-after-from-slow-promise`,
      })
    })
  })

  if (runtime !== 'edge' || !isNextDev || isTurbopack || isRspack) {
    registerInterruptedRenderTests(context)
  }

  test('runs in middleware', async () => {
    const requestId = `${Date.now()}`
    const res = await fetch(
      next.url + pathPrefix + `/middleware/redirect-source?requestId=${requestId}`,
      {
        redirect: 'follow',
        headers: {
          cookie: 'testCookie=testValue',
        },
      }
    )

    expect(res.status).toBe(200)
    await retry(async () => {
      expect(await getLogs()).toContain({
        source: '[middleware] /middleware/redirect-source',
        requestId,
        cookies: { testCookie: 'testValue' },
      })
    })
  })

  test('only runs callbacks after the response is fully sent', async () => {
    const pageStartedFetching = promiseWithResolvers<void>()
    pageStartedFetching.promise.catch(() => {})
    const shouldSendResponse = promiseWithResolvers<void>()
    shouldSendResponse.promise.catch(() => {})

    const abort = (error: Error) => {
      pageStartedFetching.reject(new Error('pageStartedFetching was aborted', { cause: error }))
      shouldSendResponse.reject(
        new Error('shouldSendResponse was aborted', {
          cause: error,
        })
      )
    }

    const proxyServer = await createProxyServer({
      async onFetch(_, request) {
        if (request.url === 'https://example.test/delayed-request') {
          pageStartedFetching.resolve()
          await shouldSendResponse.promise
          return new Response('')
        }
      },
    })

    try {
      const pendingReq = fetch(next.url + pathPrefix + '/delay', {
        headers: { 'Next-Test-Proxy-Port': String(proxyServer.port) },
      }).then(
        async (res) => {
          if (res.status !== 200) {
            const err = new Error(`Got non-200 response (${res.status}) for ${res.url}, aborting`)
            abort(err)
            throw err
          }
          return res
        },
        (err) => {
          abort(err)
          throw err
        }
      )

      await Promise.race([
        pageStartedFetching.promise,
        pendingReq, // if the page throws before it starts fetching, we want to catch that
        timeoutPromise(10_000, 'Timeout while waiting for the page to call fetch'),
      ])

      // we blocked the request from completing, so there should be no logs yet,
      // because after() shouldn't run callbacks until the request is finished.
      expect(await getLogs()).not.toContain({
        source: '[page] /delay (Page)',
      })
      expect(await getLogs()).not.toContain({
        source: '[page] /delay (Inner)',
      })

      shouldSendResponse.resolve()
      await pendingReq.then((res) => res.text())

      // the request is finished, so after() should run, and the logs should appear now.
      await retry(async () => {
        expect(await getLogs()).toContain({
          source: '[page] /delay (Page)',
        })
        expect(await getLogs()).toContain({
          source: '[page] /delay (Inner)',
        })
      })
    } finally {
      proxyServer.close()
    }
  })

  test('runs in generateMetadata()', async ({ browser }) => {
    await openPage(browser, next, pathPrefix + '/123/with-metadata')
    expect(await getLogs()).toContain({
      source: '[metadata] /[id]/with-metadata',
      value: '123',
    })
  })

  test('does not allow modifying cookies in a callback', async ({ browser }) => {
    const EXPECTED_ERROR =
      /An error occurred in a function passed to `after\(\)`: .+?: Cookies can only be modified in a Server Action or Route Handler\./

    await openPage(browser, next, pathPrefix + '/123/setting-cookies')
    // after() from render
    expect(await getCliOutput()).toMatch(EXPECTED_ERROR)

    const cookie1 = await readText(browser, '#cookie')
    expect(cookie1).toEqual('Cookie: null')

    const cliOutputIndex = (await getCliOutput()).length
    try {
      await click(browser, 'button[type="submit"]')

      await retry(async () => {
        const cookie1 = await readText(browser, '#cookie')
        expect(cookie1).toEqual('Cookie: "action"')
        const newLogs = (await getCliOutput()).slice(cliOutputIndex)
        // // after() from action
        expect(newLogs).toMatch(EXPECTED_ERROR)
      })
    } finally {
      await browser.evaluate(() => {
        document.cookie = 'testCookie=;path=/;max-age=-1'
        return null
      })
    }
  })
}

export function registerInterruptedRenderTests({
  next,
  pathPrefix,
  getLogs,
}: ReturnType<typeof setupNextAfterTests>) {
  test.describe('interrupted RSC renders', () => {
    // This is currently broken with Turbopack.
    // https://github.com/vercel/next.js/pull/75989

    test('runs callbacks if redirect() was called', async ({ browser }) => {
      await openPage(browser, next, pathPrefix + '/interrupted/calls-redirect')

      await retry(async () => {
        expect(await getLogs()).toContain({
          source: '[page] /interrupted/calls-redirect',
        })
        expect(await getLogs()).toContain({
          source: '[page] /interrupted/redirect-target',
        })
      })
    })

    test('runs callbacks if notFound() was called', async ({ browser }) => {
      await openPage(browser, next, pathPrefix + '/interrupted/calls-not-found')
      expect(await getLogs()).toContain({
        source: '[page] /interrupted/calls-not-found',
      })
    })

    test('runs callbacks if a user error was thrown in the RSC render', async ({ browser }) => {
      await openPage(browser, next, pathPrefix + '/interrupted/throws-error')
      expect(await getLogs()).toContain({
        source: '[page] /interrupted/throws-error',
      })
    })

    test('runs callbacks if a request is aborted before the page finishes streaming', async () => {
      const abortController = new AbortController()
      const res = await fetch(next.url + pathPrefix + '/interrupted/incomplete-stream/hang', {
        signal: abortController.signal,
      })
      expect(res.status).toBe(200)

      const textDecoder = new TextDecoder()
      for await (const rawChunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        const chunk = textDecoder.decode(rawChunk)
        // we found the loading fallback for the part that hangs forever, so we know we won't progress any further
        if (chunk.includes('Loading...')) {
          break
        }
      }
      abortController.abort()

      await retry(async () => {
        expect(await getLogs()).toContain({
          source: '[page] /interrupted/incomplete-stream/hang',
        })
      })
    })

    test('runs callbacks if the browser disconnects before the page finishes streaming', async ({
      browser,
    }) => {
      // `next.browser()` always waits for the `load` event, which we don't want here.
      // (because the page hangs forever while streaming and will thus never fire `load`)
      // but we can't easily bypass that, so go to a dummy page first
      await openPage(browser, next, pathPrefix + '/interrupted/incomplete-stream/start')
      expect(await readText(browser, 'h1')).toEqual('Start')

      // navigate to a page that hangs forever while streaming...
      // NOTE: this needs to be a soft navigation (using Link), playwright seems to hang otherwise
      await click(browser, 'a')
      await retry(async () => {
        expect(await hasElement(browser, '#loading-fallback')).toBe(true)
      })

      // ...but navigate away before streaming is finished (it hangs forever, so it will never finish)
      await browser.goto(new URL(pathPrefix + '/interrupted/incomplete-stream/end', next.url).href)
      expect(await readText(browser, 'h1')).toEqual('End')

      await retry(async () => {
        expect(await getLogs()).toContain({
          source: '[page] /interrupted/incomplete-stream/hang',
        })
      })
    })
  })
}

export function registerNextAfterRequestContextTests(
  source: string,
  runtime: Runtime,
  context: 'page' | 'route-handler' | 'middleware'
) {
  const { next, pathPrefix, getLogs, resetLogIsolation } = setupNextAfterTests(
    source,
    runtime,
    true
  )

  test.describe('uses waitUntil from request context if available', () => {
    const { name, path, expectedLog } = {
      page: {
        name: 'in a page',
        path: '/provided-request-context/page',
        expectedLog: { source: '[page] /provided-request-context/page' },
      },
      'route-handler': {
        name: 'in a route handler',
        path: '/provided-request-context/route',
        expectedLog: {
          source: '[route handler] /provided-request-context/route',
        },
      },
      middleware: {
        name: 'in middleware',
        path: '/provided-request-context/middleware',
        expectedLog: {
          source: '[middleware] /provided-request-context/middleware',
        },
      },
    }[context]

    test(name, async ({ browser }) => {
      resetLogIsolation() // sandbox resets `next.cliOutput` to empty
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            // this needs to be injected as early as possible, before the server tries to read the context
            // (which may be even before we load the page component in dev mode)
            'instrumentation.js',
            outdent`
            import { injectRequestContext } from './utils/provided-request-context'
            export function register() {
             if (process.env.NEXT_RUNTIME === 'edge') {
               // these tests only run 'next dev/start', and for edge things,
               // instrumentation runs *again* inside the sandbox.
               // we don't want that, because the sandbox wouldn't have access to globals from outside
               // and thus wouldn't normally see the request context
               return;
             }
              injectRequestContext();
            }
          `,
          ],
        ])
      )

      await openPage(browser, next, pathPrefix + path)
      await retry(async () => {
        const logs = await getLogs()
        expect(logs).toContain('waitUntil from "@next/request-context" was called')
        expect(logs).toContain(expectedLog)
      })
    })
  })
}

function promiseWithResolvers<T>() {
  let resolve: (value: T) => void = undefined!
  let reject: (error: unknown) => void = undefined!
  const promise = new Promise<T>((_resolve, _reject) => {
    resolve = _resolve
    reject = _reject
  })
  return { promise, resolve, reject }
}

function timeoutPromise(duration: number, message = 'Timeout') {
  return new Promise<never>((_, reject) =>
    AbortSignal.timeout(duration).addEventListener('abort', () => reject(new Error(message)))
  )
}
