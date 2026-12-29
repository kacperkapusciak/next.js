// Ported from test/development/middleware-dev-update/middleware-dev-update.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Middleware development errors', () => {
  const next = createNextApp({
    source: 'test/development/middleware-dev-update/middleware-dev-update.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let middlewareContent: string
  test.beforeAll(async () => {
    middlewareContent = await next.call<string>('readFile', 'middleware.js')
  })

  async function assertMiddlewareFetch(hasMiddleware: boolean, path = '/') {
    await expect(async () => {
      const res = await fetch(next.url + path)
      expect(res.status).toBe(200)
      expect(res.headers.get('x-from-middleware')).toBe(hasMiddleware ? 'true' : null)
    }).toPass({ timeout: 3_000 })
  }

  async function assertMiddlewareRender(browser: Browser, hasMiddleware: boolean, path = '/') {
    await openPage(browser, next, path)
    await browser.locator('#from-middleware').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#from-middleware')).toHaveText(hasMiddleware ? 'true' : 'null', {
      timeout: 3_000,
    })
  }

  test.describe('when middleware is removed', () => {
    let stderrLog = ''
    const onStderr = (msg: unknown) => {
      stderrLog += msg
    }

    test.beforeEach(async () => {
      stderrLog = ''
      await next.call('on', 'stderr', onStderr)

      await next.patchFile('middleware.js', middlewareContent)
      await assertMiddlewareFetch(true)
      await next.call('deleteFile', 'middleware.js')
    })

    test.afterEach(async () => {
      await next.call('off', 'stderr', onStderr)
      await next.patchFile('middleware.js', middlewareContent)
    })

    test('sends response correctly', async ({ browser }) => {
      await assertMiddlewareFetch(false)
      await assertMiddlewareRender(browser, false)

      // Mirrors integration `assert no extra message on stderr` (context.logs.stderr).
      await expect.poll(() => stderrLog, { timeout: 3_000 }).not.toContain('error')
    })
  })

  test.describe('when middleware is removed and re-added', () => {
    test.beforeEach(async () => {
      await next.patchFile('middleware.js', middlewareContent)
      await assertMiddlewareFetch(true)
      await next.call('deleteFile', 'middleware.js')
      await assertMiddlewareFetch(false)
      await next.patchFile('middleware.js', middlewareContent)
    })

    test('sends response correctly', async ({ browser }) => {
      await assertMiddlewareFetch(true)
      await assertMiddlewareRender(browser, true)
    })
  })

  test.describe('when middleware is added', () => {
    test.beforeEach(async () => {
      await next.call('deleteFile', 'middleware.js')
      await assertMiddlewareFetch(false)
      await next.patchFile('middleware.js', middlewareContent)
    })

    test('sends response correctly', async ({ browser }) => {
      await assertMiddlewareFetch(true)
      await assertMiddlewareRender(browser, true)
    })
  })

  test.describe('when matcher is added', () => {
    test.beforeEach(async () => {
      await next.patchFile(
        'middleware.js',
        middlewareContent +
          `
        export const config = {
          matcher: '/',
        }
      `
      )
      await assertMiddlewareFetch(true)

      await next.patchFile(
        'middleware.js',
        middlewareContent +
          `
        export const config = {
          matcher: '/asdf',
        }
      `
      )
    })

    test.afterEach(async () => {
      await next.patchFile('middleware.js', middlewareContent)
    })

    test('sends response correctly', async ({ browser }) => {
      // The source wraps both in a second 3 s `retry`, which the first one uses up.
      await assertMiddlewareFetch(true, '/asdf')
      await assertMiddlewareRender(browser, true, '/asdf')
    })
  })
})
