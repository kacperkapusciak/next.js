// Ported from test/e2e/middleware-custom-matchers-i18n/test/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('Middleware custom matchers i18n', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-custom-matchers-i18n/test/index.test.ts',
    setup: {
      files: fileRef('../app'),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each(['/hello', '/en/hello', '/nl-NL/hello', '/nl-NL/about'])(
    'should match %s',
    async (path) => {
      const res = await fetch(next.url + path)
      console.log(res.status)
      expect(res.status).toBe(200)
      expect(res.headers.get('x-from-middleware')).toBeDefined()
    }
  )

  test.each(['/invalid/hello', '/hello/invalid', '/about', '/en/about'])(
    'should not match %s',
    async (path) => {
      const res = await fetch(next.url + path)
      expect(res.status).toBe(404)
    }
  )

  // FIXME:
  // See https://linear.app/vercel/issue/EC-160/header-value-set-on-middleware-is-not-propagated-on-client-request-of
  test.each(['hello', 'en_hello', 'nl-NL_hello', 'nl-NL_about'])(
    'should match has query on client routing %s',
    { skip: forceGate('!deploy') },
    async (id, { browser }) => {
      await openPage(browser, next, '/routes')
      await browser.evaluate('window.__TEST_NO_RELOAD = true')
      await browser.locator(`#${id}`).click()
      await expect(browser.locator('#from-middleware')).toHaveText('true')
      const noReload = await browser.evaluate('window.__TEST_NO_RELOAD')
      expect(noReload).toBe(true)
    }
  )
})

test.describe('Middleware custom matchers with root', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-custom-matchers-i18n/test/index.test.ts',
    setup: {
      files: {
        pages: fileRef('../app/pages'),
        'next.config.js': fileRef('../app/next.config.js'),
        'middleware.js': `
      import { NextResponse } from 'next/server'
      
      export const config = {
        matcher: [
          '/',
          '/((?!api|_next/static|favicon|.well-known|auth|sitemap|robots.txt|files).*)',
        ],
      };

      export default function middleware(request) {
        const nextUrl = request.nextUrl.clone()
        nextUrl.pathname = '/'
        const res = NextResponse.rewrite(nextUrl)
        res.headers.set('X-From-Middleware', 'true')
        return res
      }`,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not match', async () => {
    const res = await fetch(
      next.url +
        `/_next/static/${await next.get('buildId')}/_buildManifest.js${await next.call('getDeploymentIdQuery')}`
    )
    expect(res.status).toBe(200)
    expect(res.headers.get('x-from-middleware')).toBeFalsy()
  })
})
