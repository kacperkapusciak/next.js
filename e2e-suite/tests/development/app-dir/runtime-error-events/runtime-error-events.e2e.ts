// Ported from test/development/app-dir/runtime-error-events/runtime-error-events.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { elementByCss, observe, waitForError } from './runtime-error-events.util.ts'

test.describe('runtime-error-events', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/runtime-error-events/runtime-error-events.test.ts',
    setup: { nextConfig: { experimental: { exposeRuntimeErrorsToHMR: true } } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each([
    ['/segment', 'segment failed', 'Segment fallback'],
    ['/class', 'class failed', 'Class fallback'],
    ['/catch', 'catch failed', 'Catch fallback'],
  ])('reports a custom boundary at %s', async (pathname, message, fallback, { browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, pathname)
      if (pathname !== '/segment') {
        await (await elementByCss(browser, '#throw')).click()
      }
      await waitForError(observer, pathname, message, 'custom')
      await expect(await elementByCss(browser, '#fallback')).toHaveText(fallback)
    } finally {
      observer.close()
    }
  })

  test.each(['event', 'rejection'])(
    'reports %s errors without a catching boundary',
    async (kind, { browser }) => {
      const observer = await observe(next.url)
      try {
        await openPage(browser, next, '/events')
        await (await elementByCss(browser, `#${kind}`)).click()
        await waitForError(observer, '/events', `${kind} failed`, undefined)
        await expect(await elementByCss(browser, '#content')).toHaveText('Usable preview')
      } finally {
        observer.close()
      }
    }
  )

  test('distinguishes custom global fallback from the default global fallback', async ({
    browser,
  }) => {
    await next.call('renameFile', 'app/global-error.bak', 'app/global-error.tsx')
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/render')
      await (await elementByCss(browser, '#throw')).click()
      await waitForError(observer, '/render', 'render failed', 'custom-global')
      await expect(await elementByCss(browser, '#fallback')).toHaveText('Custom global fallback')
    } finally {
      observer.close()
      await next.call('renameFile', 'app/global-error.tsx', 'app/global-error.bak')
    }
  })

  test('reports the default boundary when the custom global fallback itself throws', async ({
    browser,
  }) => {
    await next.call('renameFile', 'app/global-error.bak', 'app/global-error.tsx')
    const original = await next.call<string>('readFile', 'app/global-error.tsx')
    const observer = await observe(next.url)
    try {
      await next.patchFile(
        'app/global-error.tsx',
        original.replace(
          'return <html>',
          "throw new Error('global fallback failed'); return <html>"
        )
      )
      await openPage(browser, next, '/render')
      await (await elementByCss(browser, '#throw')).click()
      await waitForError(observer, '/render', 'global fallback failed', 'default-global')
      await expect(await elementByCss(browser, 'html#__next_error__ h1')).toHaveText(
        'This page couldn’t load',
        {
          timeout: 3_000,
        }
      )
    } finally {
      observer.close()
      await next.patchFile('app/global-error.tsx', original)
      await next.call('renameFile', 'app/global-error.tsx', 'app/global-error.bak')
    }
  })

  test('deduplicates Strict Mode render errors in the reported snapshot', async ({ browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/strict-mode')
      const state = await waitForError(
        observer,
        '/strict-mode',
        'strict render complete',
        undefined
      )
      expect(state.errors.filter((error) => error.message === 'strict render failed')).toHaveLength(
        1
      )
    } finally {
      observer.close()
    }
  })

  test('retains boundary metadata when a previously logged Error is thrown', async ({
    browser,
  }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/reused')
      await (await elementByCss(browser, '#log')).click()
      await waitForError(observer, '/reused', 'reused error', undefined)
      await (await elementByCss(browser, '#throw')).click()
      const state = await waitForError(observer, '/reused', 'reused error', 'custom')
      expect(state.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ message: 'reused error', type: 'console' }),
          expect.objectContaining({
            message: 'reused error',
            type: 'runtime',
            boundary: { kind: 'custom', name: 'Boundary' },
          }),
        ])
      )
      await expect(await elementByCss(browser, '#fallback')).toHaveText('Caught')
    } finally {
      observer.close()
    }
  })

  test('keeps hydration recovery distinct from an uncaught error', async ({ browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/hydration')
      await expect(() => {
        const errors = observer.messages
          .filter((state) => state.pathname === '/hydration')
          .flatMap((state) => state.errors)
        const error = errors.find((error) => error.type === 'recoverable')
        expect(error).toBeDefined()
        expect(error!.fatal).toBe(false)
        expect(error!.boundary).toBeUndefined()
      }).toPass({ timeout: 3_000 })
      await expect(await elementByCss(browser, '#content')).toHaveText('client text')
    } finally {
      observer.close()
    }
  })

  test('reports a non-Error App Router render failure', async ({ browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/non-error')
      const state = await waitForError(
        observer,
        '/non-error',
        'non-Error render failed',
        'default-global'
      )
      const error = state.errors.find((error) => error.message === 'non-Error render failed')!
      expect(error.errorName).toBe('Error')
    } finally {
      observer.close()
    }
  })

  test('reports Next root callback failures as fatal without a catching boundary', async ({
    browser,
  }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/uncaught')
      await (await elementByCss(browser, '#throw')).click()
      await waitForError(observer, '/uncaught', 'uncaught root failed', undefined, true)
      await expect(await elementByCss(browser, '#content')).toHaveText('Main app still mounted')
    } finally {
      observer.close()
    }
  })
  test('promotes a logged error to fatal while preserving its boundary', async ({ browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/promote')
      await (await elementByCss(browser, '#log')).click()
      await waitForError(observer, '/promote', 'promoted error', undefined, false)
      await (await elementByCss(browser, '#throw')).click()
      const state = await waitForError(
        observer,
        '/promote',
        'promoted error',
        'default-global',
        true
      )
      expect(state.errors.filter((error) => error.message === 'promoted error')).toHaveLength(1)
    } finally {
      observer.close()
    }
  })
})

test.describe('runtime-error-events disabled by default', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/runtime-error-events/runtime-error-events.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('preserves overlay deduplication and MCP output without reporting runtime events', async ({
    browser,
  }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/reused')
      await (await elementByCss(browser, '#log')).click()
      await (await elementByCss(browser, '#throw')).click()
      await expect(await elementByCss(browser, '#fallback')).toHaveText('Caught')

      observer.socket.send(
        JSON.stringify({
          event: 'runtimeErrors',
          pathname: '/injected',
          errorState: {
            routerType: 'app',
            errors: [
              {
                id: 1,
                type: 'runtime',
                fatal: true,
                error: {
                  name: 'Error',
                  message: 'must not publish',
                  source: null,
                },
                frames: [],
              },
            ],
          },
        })
      )
      await new Promise<void>((resolve) => {
        observer.socket.once('pong', () => resolve())
        observer.socket.ping()
      })

      await expect(async () => {
        const response = await fetch(`${next.url}/_next/mcp`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json, text/event-stream',
          },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 'flag-off',
            method: 'tools/call',
            params: { name: 'get_errors', arguments: {} },
          }),
        })
        const match = (await response.text()).match(/data: ({.*})/s)
        const errors = JSON.parse(JSON.parse(match![1]).result.content[0].text)
        const session = errors.sessionErrors.find(
          (entry: { url: string }) => entry.url === '/reused'
        )
        expect(session.runtimeErrors).toHaveLength(1)
        expect(session.runtimeErrors[0].message).toBe('reused error')
        expect(session.runtimeErrors[0]).not.toHaveProperty('fatal')
        expect(session.runtimeErrors[0]).not.toHaveProperty('boundary')
      }).toPass({ timeout: 3_000 })
      expect(observer.messages).toEqual([])
      const lateObserver = await observe(next.url)
      try {
        expect(lateObserver.messages).toEqual([])
      } finally {
        lateObserver.close()
      }
    } finally {
      observer.close()
    }
  })
})

test.describe('runtime-error-events private env', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/runtime-error-events/runtime-error-events.test.ts',
    setup: {
      env: { __NEXT_EXPOSE_RUNTIME_ERRORS_TO_HMR: 'enabled' },
      nextConfig: { experimental: { exposeRuntimeErrorsToHMR: false } },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('enables reporting when the experimental config is false', async ({ browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/events')
      await (await elementByCss(browser, '#event')).click()
      await waitForError(observer, '/events', 'event failed', undefined)
    } finally {
      observer.close()
    }
  })
})
