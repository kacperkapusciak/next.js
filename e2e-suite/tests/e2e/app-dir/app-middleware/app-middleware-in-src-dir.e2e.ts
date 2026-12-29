// Ported from test/e2e/app-dir/app-middleware/app-middleware-in-src-dir.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app dir - middleware with middleware in src dir', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-middleware/app-middleware-in-src-dir.test.ts',
    setup: {
      files: {
        'src/app': fileRef('app'),
        'next.config.js': fileRef('next.config.js'),
        'src/middleware.js': `
      import { NextResponse } from 'next/server'
      import { cookies } from 'next/headers'

      export async function middleware(request) {
        const cookie = (await cookies()).get('test-cookie')
        return NextResponse.json({ cookie })
      }
    `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('works without crashing when using RequestStore', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.setCookies([
      { url: next.url, name: 'test-cookie', value: 'test-cookie-response' },
    ])
    await browser.reload()

    const html = await browser.evaluate(() => document.documentElement.innerHTML)

    expect(html).toContain('test-cookie-response')
  })
})
