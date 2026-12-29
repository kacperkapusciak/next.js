// Ported from test/e2e/middleware-matcher/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper } from '../../../support/overlay.ts'

const { normalizeMiddlewareManifest } = await loadRepoHelper<
  typeof import('../../../../test/e2e/middleware-matcher/utils.ts')
>('test/e2e/middleware-matcher/utils.ts')

/** `elementByCss().text()`: waits for the first match, then reads it once. */
async function text(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return (await element.textContent()) ?? ''
}

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
test.describe('Middleware can set the matcher in its config', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-matcher/index.test.ts',
    setup: {
      files: fileRef('app'),
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does add the header for root request', async () => {
    const response = await fetch(next.url + '/')
    expect(response.headers.get('X-From-Middleware')).toBe('true')
    expect(await response.text()).toContain('root page')
  })

  test('adds the header for a matched path', async () => {
    const response = await fetch(next.url + '/with-middleware')
    expect(response.headers.get('X-From-Middleware')).toBe('true')
    expect(await response.text()).toContain('This should run the middleware')
  })

  test('adds the header for a matched data path (with header)', async () => {
    const response = await fetch(
      next.url + `/_next/data/${await next.get('buildId')}/with-middleware.json`,
      { headers: { 'x-nextjs-data': '1' } }
    )
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'Hello, cruel world.',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('adds the header for a matched data path (without header)', async () => {
    const response = await fetch(
      next.url + `/_next/data/${await next.get('buildId')}/with-middleware.json`
    )
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'Hello, cruel world.',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('adds the header for another matched path', async () => {
    const response = await fetch(next.url + '/another-middleware')
    expect(response.headers.get('X-From-Middleware')).toBe('true')
    expect(await response.text()).toContain('This should also run the middleware')
  })

  test('adds the header for another matched data path', async () => {
    const response = await fetch(
      next.url + `/_next/data/${await next.get('buildId')}/another-middleware.json`,
      { headers: { 'x-nextjs-data': '1' } }
    )
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'Hello, magnificent world.',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('does add the header for root data request', async () => {
    const response = await fetch(next.url + `/_next/data/${await next.get('buildId')}/index.json`, {
      headers: { 'x-nextjs-data': '1' },
    })
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'Hello, world.',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('should load matches in client matchers correctly', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(async () => {
      const matchers = await browser.evaluate<Array<{ regexp: string }>>(
        isNextDev ? 'window.__DEV_MIDDLEWARE_MATCHERS' : 'window.__MIDDLEWARE_MATCHERS'
      )

      expect(matchers.some((m) => m.regexp.includes('with-middleware'))).toBe(true)
      expect(matchers.some((m) => m.regexp.includes('another-middleware'))).toBe(true)
    }).toPass({ timeout: 3_000 })
  })

  if (!isNextDev) {
    test('produces the expected middleware manifest', async () => {
      const manifest = JSON.parse(
        await next.call<string>('readFile', '.next/server/middleware-manifest.json')
      )

      await expectInlineSnapshot(
        normalizeMiddlewareManifest(manifest),
        `
       {
         "functions": {},
         "middleware": {
           "/": {
             "assets": [],
             "entrypoint": "<entrypoint>",
             "env": {
               "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY": "<redacted>",
               "__NEXT_BUILD_ID": "<redacted>",
               "__NEXT_PREVIEW_MODE_ENCRYPTION_KEY": "<redacted>",
               "__NEXT_PREVIEW_MODE_ID": "<redacted>",
               "__NEXT_PREVIEW_MODE_SIGNING_KEY": "<redacted>",
             },
             "files": "<files>",
             "matchers": [
               {
                 "originalSource": "/",
                 "regexp": "^(?:\\/(_next\\/data\\/[^/]{1,}))?(?:\\/(\\/?index|\\/?index\\.json|\\/?index(?:\\.rsc|\\.segments\\/.+\\.segment\\.rsc)))?[\\/#\\?]?$",
               },
               {
                 "originalSource": "/with-middleware/:path*",
                 "regexp": "^(?:\\/(_next\\/data\\/[^/]{1,}))?\\/with-middleware(?:\\/((?:[^\\/#\\?]+?)(?:\\/(?:[^\\/#\\?]+?))*))?(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
               },
               {
                 "originalSource": "/another-middleware/:path*",
                 "regexp": "^(?:\\/(_next\\/data\\/[^/]{1,}))?\\/another-middleware(?:\\/((?:[^\\/#\\?]+?)(?:\\/(?:[^\\/#\\?]+?))*))?(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
               },
               {
                 "originalSource": "/_sites/:path((?![^/]*\\.json$)[^/]+$)",
                 "regexp": "^(?:\\/(_next\\/data\\/[^/]{1,}))?\\/_sites(?:\\/((?![^/]*\\.json$)[^/]+$))(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
               },
             ],
             "name": "middleware",
             "page": "/",
             "wasm": [],
           },
         },
         "sortedMiddleware": [
           "/",
         ],
         "version": 3,
       }
      `
      )
    })
  }

  test('should navigate correctly with matchers', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.evaluate('window.beforeNav = 1')

    await browser.locator('#to-another-middleware').click()
    await browser.locator('#another-middleware').waitFor({ timeout: 10_000 })

    expect(JSON.parse(await text(browser, '#props'))).toEqual({
      message: 'Hello, magnificent world.',
    })

    await browser.locator('#to-index').click()
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await browser.locator('#to-blog-slug-1').click()
    await browser.locator('#blog').waitFor({ timeout: 10_000 })
    expect(JSON.parse(await text(browser, '#props'))).toEqual({
      message: 'Hello, magnificent world.',
      params: {
        slug: 'slug-1',
      },
    })

    await browser.locator('#to-blog-slug-2').click()
    await expect
      .poll(() => browser.evaluate('document.documentElement.innerHTML'), { timeout: 3_000 })
      .toMatch(/"slug":"slug-2"/)
    expect(JSON.parse(await text(browser, '#props'))).toEqual({
      message: 'Hello, magnificent world.',
      params: {
        slug: 'slug-2',
      },
    })
  })
})

test.describe('using a single matcher', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-matcher/index.test.ts',
    setup: {
      files: {
        'pages/[...route].js': `
        export default function Page({ message }) {
          return <div>
            <p>root page</p>
            <p>{message}</p>
          </div>
        }

        export const getServerSideProps = ({ params }) => {
          return {
            props: {
              message: "Hello from /" + params.route.join("/")
            }
          }
        }
      `,
        'middleware.js': `
        import { NextResponse } from 'next/server'
        export const config = {
          matcher: '/middleware/works'
        };
        export default (req) => {
          const res = NextResponse.next();
          res.headers.set('X-From-Middleware', 'true');
          return res;
        }
      `,
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('does not add the header for root request', async () => {
    const response = await fetch(next.url + '/')
    expect(response.headers.get('X-From-Middleware')).toBeFalsy()
  })

  test('does not add the header for root data request', async () => {
    const response = await fetch(next.url + `/_next/data/${await next.get('buildId')}/index.json`, {
      headers: { 'x-nextjs-data': '1' },
    })
    expect(response.headers.get('X-From-Middleware')).toBeFalsy()
  })

  test('adds the header for a matched path', async () => {
    const response = await fetch(next.url + '/middleware/works')
    expect(await response.text()).toContain('Hello from /middleware/works')
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('adds the headers for a matched data path (with header)', async () => {
    const response = await fetch(
      next.url + `/_next/data/${await next.get('buildId')}/middleware/works.json`,
      { headers: { 'x-nextjs-data': '1' } }
    )
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'Hello from /middleware/works',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('adds the header for a matched data path (without header)', async () => {
    const response = await fetch(
      next.url + `/_next/data/${await next.get('buildId')}/middleware/works.json`
    )
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'Hello from /middleware/works',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('does not add the header for an unmatched path', async () => {
    const response = await fetch(next.url + '/about/me')
    expect(await response.text()).toContain('Hello from /about/me')
    expect(response.headers.get('X-From-Middleware')).toBeNull()
  })
})

test.describe('using root matcher', () => {
  const next = createNextApp({
    source: 'test/e2e/middleware-matcher/index.test.ts',
    setup: {
      files: {
        'pages/index.js': `
        export function getStaticProps() {
          return {
            props: {
              message: 'hello world'
            }
          }
        }

        export default function Home({ message }) {
          return <div>Hi there!</div>
        }
      `,
        'middleware.js': `
        import { NextResponse } from 'next/server'
        export default (req) => {
          const res = NextResponse.next();
          res.headers.set('X-From-Middleware', 'true');
          return res;
        }

        export const config = { matcher: '/' };
      `,
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('adds the header to the /', async () => {
    const response = await fetch(next.url + '/')
    expect(response.status).toBe(200)
    expect(Object.fromEntries(response.headers)).toMatchObject({
      'x-from-middleware': 'true',
    })
  })

  test('adds the header to the /index', async () => {
    const response = await fetch(next.url + '/index')
    expect(Object.fromEntries(response.headers)).toMatchObject({
      'x-from-middleware': 'true',
    })
  })

  test('adds the header for a matched data path (with header)', async () => {
    const response = await fetch(next.url + `/_next/data/${await next.get('buildId')}/index.json`, {
      headers: { 'x-nextjs-data': '1' },
    })
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'hello world',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })

  test('adds the header for a matched data path (without header)', async () => {
    const response = await fetch(next.url + `/_next/data/${await next.get('buildId')}/index.json`)
    expect(await response.json()).toMatchObject({
      pageProps: {
        message: 'hello world',
      },
    })
    expect(response.headers.get('X-From-Middleware')).toBe('true')
  })
})
