// Ported from test/e2e/gssp-redirect/gssp-redirect.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

async function readText(browser: Browser, selector: string, timeout = 5_000) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout })
  return (await element.textContent())!
}

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

test.describe('GS(S)P Redirect Support', () => {
  const next = createNextApp({
    source: 'test/e2e/gssp-redirect/gssp-redirect.test.ts',
    setup: {
      dependencies: {
        react: '19.3.0-canary-fef12a01-20260413',
        'react-dom': '19.3.0-canary-fef12a01-20260413',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should apply temporary redirect when visited directly for GSSP page', async () => {
    const res = await fetch(next.url + '/gssp-blog/redirect-1', {
      redirect: 'manual',
    })
    expect(res.status).toBe(307)

    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(pathname).toBe('/404')
  })

  test('should apply permanent redirect when visited directly for GSSP page', async () => {
    const res = await fetch(next.url + '/gssp-blog/redirect-permanent', {
      redirect: 'manual',
    })
    expect(res.status).toBe(308)

    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(pathname).toBe('/404')
    expect(res.headers.get('refresh')).toMatch(/url=\/404/)
  })

  test('should apply statusCode 301 redirect when visited directly for GSSP page', async () => {
    const res = await fetch(next.url + '/gssp-blog/redirect-statusCode-301', {
      redirect: 'manual',
    })
    expect(res.status).toBe(301)

    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(pathname).toBe('/404')
    expect(res.headers.get('refresh')).toBe(null)
  })

  test('should apply statusCode 303 redirect when visited directly for GSSP page', async () => {
    const res = await fetch(next.url + '/gssp-blog/redirect-statusCode-303', {
      redirect: 'manual',
    })
    expect(res.status).toBe(303)

    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(pathname).toBe('/404')
    expect(res.headers.get('refresh')).toBe(null)
  })

  test('should apply redirect when fallback GSP page is visited directly (internal dynamic)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog/redirect-dest-_gsp-blog_first')

    await browser.locator('#gsp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
    const initialHref = await browser.evaluate<string>('window.initialHref')
    const { pathname } = new URL(initialHref)
    expect(pathname).toBe('/gsp-blog/redirect-dest-_gsp-blog_first')
  })

  test('should apply redirect when fallback blocking GSP page is visited directly (internal dynamic)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog-blocking/redirect-dest-_gsp-blog_first')

    await browser.locator('#gsp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
    const initialHref = await browser.evaluate<string>('window.initialHref')
    const { pathname } = new URL(initialHref)
    expect(pathname).toBe('/gsp-blog/first')
  })

  test('should apply redirect when fallback blocking GSP page is visited directly (internal dynamic) second visit', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog-blocking/redirect-dest-_gsp-blog_first')

    await browser.locator('#gsp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
    const initialHref = await browser.evaluate<string>('window.initialHref')
    const { pathname } = new URL(initialHref)
    expect(pathname).toBe('/gsp-blog/first')
  })

  test('should apply redirect when fallback blocking GSP page is visited directly (internal dynamic) with revalidate', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog-blocking/redirect-revalidate-dest-_gsp-blog_first')

    await browser.locator('#gsp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
    const initialHref = await browser.evaluate<string>('window.initialHref')
    const { pathname } = new URL(initialHref)
    expect(pathname).toBe('/gsp-blog/first')
  })

  test('should apply redirect when fallback blocking GSP page is visited directly (internal dynamic) with revalidate second visit', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog-blocking/redirect-revalidate-dest-_gsp-blog_first')

    await browser.locator('#gsp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
    const initialHref = await browser.evaluate<string>('window.initialHref')
    const { pathname } = new URL(initialHref)
    expect(pathname).toBe('/gsp-blog/first')
  })

  if (isNextStart) {
    test('should apply redirect when fallback GSP page is visited directly (internal dynamic) 2nd visit', async ({
      browser,
    }) => {
      await openPage(browser, next, '/gsp-blog/redirect-dest-_gsp-blog_first')

      await browser.locator('#gsp').waitFor({ timeout: 10_000 })

      const props = JSON.parse(await readText(browser, '#props'))
      expect(props).toEqual({
        params: {
          post: 'first',
        },
      })
      const initialHref = await browser.evaluate<string>('window.initialHref')
      const { pathname } = new URL(initialHref)
      expect(pathname).toBe('/gsp-blog/first')
    })
  }

  test('should apply redirect when fallback GSP page is visited directly (internal normal)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog/redirect-dest-_')

    await browser.locator('#index').waitFor({ timeout: 10_000 })

    const initialHref = await browser.evaluate<string>('window.initialHref')
    const { pathname } = new URL(initialHref)
    expect(pathname).toBe('/gsp-blog/redirect-dest-_')
  })

  if (isNextStart) {
    test('should apply redirect when fallback GSP page is visited directly (internal normal) 2nd visit', async ({
      browser,
    }) => {
      await openPage(browser, next, '/gsp-blog/redirect-dest-_')

      await browser.locator('#index').waitFor({ timeout: 10_000 })

      const initialHref = await browser.evaluate<string>('window.initialHref')
      const { pathname } = new URL(initialHref)
      expect(pathname).toBe('/')
    })
  }

  test('should apply redirect when fallback GSP page is visited directly (external)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog/redirect-dest-_missing')

    await expect(async () => {
      const html = await browser.evaluate(() => document.documentElement.innerHTML)
      expect(html).toMatch(/oops not found/)
    }).toPass({ timeout: 3_000 })

    const initialHref = await browser.evaluate<string>('window.initialHref')
    expect(initialHref).toBeFalsy()

    const curUrl = await browser.url()
    const { pathname } = new URL(curUrl)
    expect(pathname).toBe('/missing')
  })

  test('should apply redirect when fallback GSP page is visited directly (external domain)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gsp-blog/redirect-dest-external')

    await expect(async () => {
      const hostname = await browser.evaluate(() => document.location.hostname)
      expect(hostname).toBe('example.vercel.sh')
    }).toPass({ timeout: 3_000 })

    const initialHref = await browser.evaluate<string>('window.initialHref')
    expect(initialHref).toBeFalsy()
  })

  test('should apply redirect when fallback GSSP page is visited directly (external domain)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gssp-blog/redirect-dest-external')

    await expect(async () => {
      const hostname = await browser.evaluate(() => document.location.hostname)
      expect(hostname).toBe('example.vercel.sh')
    }).toPass({ timeout: 3_000 })

    const initialHref = await browser.evaluate<string>('window.initialHref')
    expect(initialHref).toBeFalsy()

    const res = await fetch(next.url + '/gssp-blog/redirect-dest-external', {
      redirect: 'manual',
    })
    expect(res.status).toBe(307)

    const parsed = new URL(res.headers.get('location')!, res.url)
    expect(parsed.hostname).toBe('example.vercel.sh')
    expect(parsed.pathname).toBe('/')
  })

  test('should apply redirect when GSSP page is navigated to client-side (internal dynamic)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/gssp-blog/redirect-dest-_gssp-blog_first')

    await browser.locator('#gssp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
  })

  test('should apply redirect when GSSP page is navigated to client-side (internal normal)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.evaluate(`(function () {
      window.next.router.push('/gssp-blog/redirect-dest-_another')
    })()`)
    await browser.locator('#another').waitFor({ timeout: 10_000 })

    await browser.locator('#another').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#another')).toHaveText('another Page')
  })

  test('should apply redirect when GSSP page is navigated to client-side (external)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.evaluate(`(function () {
      window.next.router.push('/gssp-blog/redirect-dest-_gssp-blog_first')
    })()`)
    await browser.locator('#gssp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
  })

  test('should apply redirect when GSP page is navigated to client-side (internal)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.evaluate(`(function () {
      window.next.router.push('/gsp-blog/redirect-dest-_another')
    })()`)
    await browser.locator('#another').waitFor({ timeout: 10_000 })

    await browser.locator('#another').waitFor({ timeout: 5_000 })
    await expect(browser.locator('#another')).toHaveText('another Page')
  })

  test('should apply redirect when GSP page is navigated to client-side (external)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    await browser.evaluate(`(function () {
      window.next.router.push('/gsp-blog/redirect-dest-_gsp-blog_first')
    })()`)
    await browser.locator('#gsp').waitFor({ timeout: 10_000 })

    const props = JSON.parse(await readText(browser, '#props'))
    expect(props).toEqual({
      params: {
        post: 'first',
      },
    })
  })

  test('should not replace history of the origin page when GSSP page is navigated to client-side (internal normal)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/another?mark_as=root')

    await browser.evaluate(`(function () {
      window.next.router.push('/')
    })()`)
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.next.router.push('/gssp-blog/redirect-dest-_another')
    })()`)
    await browser.locator('#another').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.history.back()
    })()`)

    await expect(async () => {
      const curUrl = await browser.url()
      const { pathname, search } = new URL(curUrl)
      expect(pathname + search).toEqual('/')
    }).toPass({ timeout: 3_000 })
  })

  test('should not replace history of the origin page when GSSP page is navigated to client-side (external)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/another?mark_as=root')

    await browser.evaluate(`(function () {
      window.next.router.push('/')
    })()`)
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.next.router.push('/gssp-blog/redirect-dest-_gssp-blog_first')
    })()`)
    await browser.locator('#gssp').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.history.back()
    })()`)

    await expect(async () => {
      const curUrl = await browser.url()
      const { pathname, search } = new URL(curUrl)
      expect(pathname + search).toEqual('/')
    }).toPass({ timeout: 3_000 })
  })

  test('should not replace history of the origin page when GSP page is navigated to client-side (internal)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/another?mark_as=root')

    await browser.evaluate(`(function () {
      window.next.router.push('/')
    })()`)
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.next.router.push('/gsp-blog/redirect-dest-_another')
    })()`)
    await browser.locator('#another').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.history.back()
    })()`)

    await expect(async () => {
      const curUrl = await browser.url()
      const { pathname, search } = new URL(curUrl)
      expect(pathname + search).toEqual('/')
    }).toPass({ timeout: 3_000 })
  })

  test('should not replace history of the origin page when GSP page is navigated to client-side (external)', async ({
    browser,
  }) => {
    await openPage(browser, next, '/another?mark_as=root')

    await browser.evaluate(`(function () {
      window.next.router.push('/')
    })()`)
    await browser.locator('#index').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.next.router.push('/gsp-blog/redirect-dest-_gsp-blog_first')
    })()`)
    await browser.locator('#gsp').waitFor({ timeout: 10_000 })

    await browser.evaluate(`(function () {
      window.history.back()
    })()`)

    await expect(async () => {
      const curUrl = await browser.url()
      const { pathname, search } = new URL(curUrl)
      expect(pathname + search).toEqual('/')
    }).toPass({ timeout: 3_000 })
  })

  if (isNextStart) {
    test('should not have errors in output', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain('Failed to update prerender files')
    })

    test('should error for redirect during prerendering', async () => {
      await next.patchFile(
        'pages/invalid/[slug].js',
        `
        export default function Post(props) {
          return "hi"
        }

        export const getStaticProps = ({ params }) => {
          return {
            redirect: {
              permanent: true,
              destination: '/another'
            }
          }
        }

        export const getStaticPaths = () => {
          return {
            paths: ['first', 'second'].map((slug) => ({ params: { slug } })),
            fallback: true,
          }
        }
      `
      )
      await next.call('stop')
      const { cliOutput } = await next.call<{ cliOutput: string }>('build')
      await next.call('deleteFile', 'pages/invalid/[slug].js')
      await next.call('start')

      expect(cliOutput).toContain(
        '`redirect` can not be returned from getStaticProps during prerendering'
      )
    })
  }
})
