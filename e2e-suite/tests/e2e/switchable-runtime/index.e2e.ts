// Ported from test/e2e/switchable-runtime/index.test.ts
// Sandbox: fresh
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, type NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

function splitLines(text: string) {
  return text
    .split(/\r?\n/g)
    .map((str) => str.trim())
    .filter(Boolean)
}

async function testRoute(
  next: NextApp,
  url: string,
  { isStatic, isEdge }: { isStatic: boolean; isEdge: boolean }
) {
  const render = async (path: string) => (await fetch(next.url + path)).text()
  const html1 = await render(url)
  const renderedAt1 = +html1.match(/Time: (\d+)/)![1]
  expect(html1).toContain(`Runtime: ${isEdge ? 'Edge' : 'Node.js'}`)

  const html2 = await render(url)
  const renderedAt2 = +html2.match(/Time: (\d+)/)![1]
  expect(html2).toContain(`Runtime: ${isEdge ? 'Edge' : 'Node.js'}`)

  if (isStatic) {
    // TODO: enable static opt tests
    // Should not be re-rendered, some timestamp should be returned.
    // expect(renderedAt1).toBe(renderedAt2)
  } else {
    // Should be re-rendered.
    expect(renderedAt1).toBeLessThan(renderedAt2)
  }
}

test.describe('Switchable runtime', () => {
  const next = createNextApp({
    source: 'test/e2e/switchable-runtime/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The source never writes to these either.
  const context = { stdout: '', stderr: '' }

  const render = async (path: string) => (await fetch(next.url + path)).text()

  if (isNextDev) {
    test.describe('Switchable runtime (dev)', () => {
      test('should not include edge api routes and edge ssr routes into dev middleware manifest', async () => {
        const res = await fetch(
          next.url + `/_next/static/${await next.get('buildId')}/_devMiddlewareManifest.json`
        )
        const devMiddlewareManifest = await res.json()
        expect(devMiddlewareManifest).toEqual([])
      })

      test('should sort edge SSR routes correctly', async () => {
        const res = await fetch(next.url + `/edge/foo`)
        const html = await res.text()

        // /edge/foo should be caught before /edge/[id]
        expect(html).toContain(`to /edge/[id]`)
      })

      test('should be able to navigate between edge SSR routes without any errors', async ({
        browser,
      }) => {
        const res = await fetch(next.url + `/edge/foo`)
        const html = await res.text()

        // /edge/foo should be caught before /edge/[id]
        expect(html).toContain(`to /edge/[id]`)

        await openPage(browser, next, '/edge/foo')

        await browser.locator('a').first().click()

        // on /edge/[id]
        await expect
          .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
            timeout: 30_000,
          })
          .toMatch(/to \/edge\/foo/)

        await browser.locator('a').first().click()

        // on /edge/foo
        await expect
          .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
            timeout: 30_000,
          })
          .toMatch(/to \/edge\/\[id\]/)

        expect(context.stdout).not.toContain('self is not defined')
        expect(context.stderr).not.toContain('self is not defined')
      })

      test.skip('should support client side navigation to ssr rsc pages', async ({ browser }) => {
        let flightRequest: string | null = null

        await openPage(browser, next, '/node', {
          beforePageLoad(page) {
            page.on('request', (request) => {
              const headers = request.headers()
              if (headers['rsc'] === '1') {
                flightRequest = request.url()
              }
            })
          },
        })

        await browser.locator('#link-node-rsc-ssr').click()
        await browser.locator('.node-rsc-ssr').waitFor({ timeout: 10_000 })

        await expect
          .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
            timeout: 30_000,
          })
          .toMatch(/This is a SSR RSC page/)
        expect(flightRequest).toContain('/node-rsc-ssr')
      })

      test.skip('should support client side navigation to ssg rsc pages', async ({ browser }) => {
        await openPage(browser, next, '/node')

        await browser.locator('#link-node-rsc-ssg').click()
        await browser.locator('.node-rsc-ssg').waitFor({ timeout: 10_000 })

        await expect
          .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
            timeout: 30_000,
          })
          .toMatch(/This is a SSG RSC page/)
      })

      test.skip('should support client side navigation to static rsc pages', async ({
        browser,
      }) => {
        await openPage(browser, next, '/node')

        await browser.locator('#link-node-rsc').click()
        await browser.locator('.node-rsc').waitFor({ timeout: 10_000 })

        await expect
          .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
            timeout: 30_000,
          })
          .toMatch(/This is a static RSC page/)
      })

      test('should not consume server.js file extension', async () => {
        const { status } = await fetch(next.url + '/legacy-extension')
        expect(status).toBe(404)
      })

      test('should build /api/hello and /api/edge as an api route with edge runtime', async () => {
        let response = await fetch(next.url + '/api/hello')
        let text = await response.text()
        expect(text).toMatch(/Hello from .+\/api\/hello/)

        response = await fetch(next.url + '/api/edge')
        text = await response.text()
        expect(text).toMatch(/Returned by Edge API Route .+\/api\/edge/)
      })

      test('should be possible to switch between runtimes in API routes', async () => {
        await expect
          .poll(() => render('/api/switch-in-dev'), { timeout: 30_000 })
          .toBe('server response')

        // Edge
        await next.patchFile(
          'pages/api/switch-in-dev.js',
          `
          export const config = {
            runtime: 'edge',
          }

          export default () => new Response('edge response')
          `
        )
        await expect
          .poll(() => render('/api/switch-in-dev'), { timeout: 30_000 })
          .toBe('edge response')

        // Server
        await next.patchFile(
          'pages/api/switch-in-dev.js',
          `
          export default function (req, res) {
            res.send('server response again')
          }
          `
        )
        await expect
          .poll(() => render('/api/switch-in-dev'), { timeout: 30_000 })
          .toBe('server response again')

        // Edge
        await next.patchFile(
          'pages/api/switch-in-dev.js',
          `
          export const config = {
            runtime: 'edge',
          }

          export default () => new Response('edge response again')
          `
        )
        await expect
          .poll(() => render('/api/switch-in-dev'), { timeout: 30_000 })
          .toBe('edge response again')
      })

      test('should be possible to switch between runtimes in pages', async () => {
        await expect
          .poll(() => render('/switch-in-dev'), { timeout: 30_000 })
          .toMatch(/Hello from edge page/)

        // Server
        await next.patchFile(
          'pages/switch-in-dev.js',
          `
          export default function Page() {
            return <p>Hello from server page</p>
          }
          `
        )
        await expect
          .poll(() => render('/switch-in-dev'), { timeout: 30_000 })
          .toMatch(/Hello from server page/)

        // Edge
        await next.patchFile(
          'pages/switch-in-dev.js',
          `
      export default function Page() {
        return <p>Hello from edge page again</p>
      }

      export const config = {
        runtime: 'experimental-edge',
      }
      `
        )
        await expect
          .poll(() => render('/switch-in-dev'), { timeout: 30_000 })
          .toMatch(/Hello from edge page again/)

        // Server
        await next.patchFile(
          'pages/switch-in-dev.js',
          `
            export default function Page() {
              return <p>Hello from server page again</p>
            }
            `
        )
        await expect
          .poll(() => render('/switch-in-dev'), { timeout: 30_000 })
          .toMatch(/Hello from server page again/)
      })

      // Doesn't work, see https://github.com/vercel/next.js/pull/39327
      test.skip('should be possible to switch between runtimes with same content', async () => {
        const fileContent = await next.call<string>(
          'readFile',
          'pages/api/switch-in-dev-same-content.js'
        )
        console.log({ fileContent })
        await expect
          .poll(() => render('/api/switch-in-dev-same-content'), { timeout: 30_000 })
          .toBe('server response')

        // Edge
        await next.patchFile(
          'pages/api/switch-in-dev-same-content.js',
          `
          export const config = {
            runtime: 'edge',
          }

          export default () => new Response('edge response')
          `
        )
        await expect
          .poll(() => render('/api/switch-in-dev-same-content'), { timeout: 30_000 })
          .toBe('edge response')

        // Server - same content as first compilation of the server runtime version
        await next.patchFile('pages/api/switch-in-dev-same-content.js', fileContent)
        await expect
          .poll(() => render('/api/switch-in-dev-same-content'), { timeout: 30_000 })
          .toBe('server response')
      })

      // TODO: investigate these failures
      test.skip('should recover from syntax error when using edge runtime', async () => {
        await expect
          .poll(() => render('/api/syntax-error-in-dev'), { timeout: 30_000 })
          .toBe('edge response')

        // Syntax error
        await next.patchFile(
          'pages/api/syntax-error-in-dev.js',
          `
        export const config = {
          runtime: 'edge',
        }

        export default  => new Response('edge response')
        `
        )
        await expect
          .poll(() => render('/api/syntax-error-in-dev'), { timeout: 30_000 })
          .toMatch(/Unexpected token/)

        // Fix syntax error
        await next.patchFile(
          'pages/api/syntax-error-in-dev.js',
          `
          export default () => new Response('edge response again')

          export const config = {
            runtime: 'edge',
          }

        `
        )
        await expect
          .poll(() => render('/api/syntax-error-in-dev'), { timeout: 30_000 })
          .toBe('edge response again')
      })

      test.skip('should not crash the dev server when invalid runtime is configured', async () => {
        await expect
          .poll(() => render('/invalid-runtime'), { timeout: 30_000 })
          .toMatch(/Hello from page without errors/)

        // Invalid runtime type
        await next.patchFile(
          'pages/invalid-runtime.js',
          `
          export default function Page() {
            return <p>Hello from page with invalid type</p>
          }

          export const config = {
            runtime: 10,
          }
            `
        )
        await expect
          .poll(() => render('/invalid-runtime'), { timeout: 30_000 })
          .toMatch(/Hello from page with invalid type/)
        expect(await next.get<string>('cliOutput')).toContain(
          'The `runtime` config must be a string. Please leave it empty or choose one of:'
        )

        // Invalid runtime
        await next.patchFile(
          'pages/invalid-runtime.js',
          `
            export default function Page() {
              return <p>Hello from page with invalid runtime</p>
            }

            export const config = {
              runtime: "asd"
            }
              `
        )
        await expect
          .poll(() => render('/invalid-runtime'), { timeout: 30_000 })
          .toMatch(/Hello from page with invalid runtime/)
        expect(await next.get<string>('cliOutput')).toContain(
          'Provided runtime "asd" is not supported. Please leave it empty or choose one of:'
        )

        // Fix the runtime
        await next.patchFile(
          'pages/invalid-runtime.js',
          `
        export default function Page() {
          return <p>Hello from page without errors</p>
        }

        export const config = {
          runtime: 'experimental-edge',
        }

        `
        )
        await expect
          .poll(() => render('/invalid-runtime'), { timeout: 30_000 })
          .toMatch(/Hello from page without errors/)
      })

      test.skip('should give proper errors for invalid runtime in app dir', async () => {
        // Invalid runtime
        await next.patchFile(
          'app/app-invalid-runtime/page.js',
          `
          export default function Page() {
            return <p>Hello from app</p>
          }
          export const runtime = 'invalid-runtime'
          `
        )
        await expect
          .poll(() => render('/app-invalid-runtime'), { timeout: 30_000 })
          .toMatch(/Hello from app/)
        expect(await next.get<string>('cliOutput')).toContain(
          'Provided runtime "invalid-runtime" is not supported. Please leave it empty or choose one of:'
        )

        await next.patchFile(
          'app/app-invalid-runtime/page.js',
          `
          export default function Page() {
            return <p>Hello from app</p>
          }`
        )
      })
    })
  } else {
    test.describe('Switchable runtime (prod)', () => {
      test('should build /static as a static page with the nodejs runtime', async () => {
        await testRoute(next, '/static', {
          isStatic: true,
          isEdge: false,
        })
      })

      test.skip('should build /node as a static page with the nodejs runtime', async () => {
        await testRoute(next, '/node', {
          isStatic: true,
          isEdge: false,
        })
      })

      test('should build /node-ssr as a dynamic page with the nodejs runtime', async () => {
        await testRoute(next, '/node-ssr', {
          isStatic: false,
          isEdge: false,
        })
      })

      test.skip('should build /node-ssg as a static page with the nodejs runtime', async () => {
        await testRoute(next, '/node-ssg', {
          isStatic: true,
          isEdge: false,
        })
      })

      test.skip('should build /node-rsc as a static page with the nodejs runtime', async () => {
        await testRoute(next, '/node-rsc', {
          isStatic: true,
          isEdge: false,
        })
      })

      test('should build /app-valid-runtime as a dynamic page with the edge runtime', async () => {
        await testRoute(next, '/app-valid-runtime', {
          isStatic: false,
          isEdge: true,
        })
      })

      // FIXME: rsc hydration
      test.skip('should build /node-rsc-ssr as a dynamic page with the nodejs runtime', async () => {
        await testRoute(next, '/node-rsc-ssr', {
          isStatic: false,
          isEdge: false,
        })
      })

      // FIXME: rsc hydration
      test.skip('should build /node-rsc-ssg as a static page with the nodejs runtime', async () => {
        await testRoute(next, '/node-rsc-ssg', {
          isStatic: true,
          isEdge: false,
        })
      })

      // FIXME: rsc hydration
      test.skip('should build /node-rsc-isr as an isr page with the nodejs runtime', async () => {
        const html1 = await render('/node-rsc-isr')
        const renderedAt1 = +html1.match(/Time: (\d+)/)![1]
        expect(html1).toContain('Runtime: Node.js')

        const html2 = await render('/node-rsc-isr')
        const renderedAt2 = +html2.match(/Time: (\d+)/)![1]
        expect(html2).toContain('Runtime: Node.js')

        expect(renderedAt1).toBe(renderedAt2)

        // Trigger a revalidation after 3s.
        await setTimeout(4000)
        await render('/node-rsc-isr')

        await expect(async () => {
          const html3 = await render('/node-rsc-isr')
          const renderedAt3 = +html3.match(/Time: (\d+)/)![1]
          expect(renderedAt2).toBeLessThan(renderedAt3)
        }).toPass({ timeout: 30_000 })
      })

      test('should build /edge as a dynamic page with the edge runtime', async () => {
        await testRoute(next, '/edge', {
          isStatic: false,
          isEdge: true,
        })
        await testRoute(next, '/rewrite/edge', {
          isStatic: false,
          isEdge: true,
        })
      })

      // TODO: edge rsc in app dir
      test.skip('should build /edge-rsc as a dynamic page with the edge runtime', async () => {
        await testRoute(next, '/edge-rsc', {
          isStatic: false,
          isEdge: true,
        })
      })

      test('should build /api/hello and /api/edge as an api route with edge runtime', async () => {
        let response = await fetch(next.url + '/api/hello')
        let text = await response.text()
        expect(text).toMatch(/Hello from .+\/api\/hello/)

        response = await fetch(next.url + '/api/edge')
        text = await response.text()
        expect(text).toMatch(/Returned by Edge API Route .+\/api\/edge/)

        // Rewrite should also work
        response = await fetch(next.url + '/rewrite/api/edge')
        text = await response.text()
        expect(text).toMatch(/Returned by Edge API Route .+\/api\/edge/)
      })

      test.skip('should display correct tree view with page types in terminal', async () => {
        const stdoutLines = splitLines(context.stdout).filter((line) => /^[┌├└/]/.test(line))
        const expectedOutputLines = splitLines(`
      ┌   /_app
      ├ ○ /404
      ├ ƒ /api/hello
      ├ ƒ /api/node
      ├ ƒ /edge
      ├ ƒ /edge-rsc
      ├ ○ /node
      ├ ● /node-rsc
      ├ ● /node-rsc-isr
      ├ ● /node-rsc-ssg
      ├ ƒ /node-rsc-ssr
      ├ ● /node-ssg
      ├ ƒ /node-ssr
      └ ○ /static
      `)

        const mappedOutputLines = expectedOutputLines.map((_line, index) => {
          /** @type {string} */
          const str = stdoutLines[index]
          const beginningOfPath = str.indexOf('/')
          const endOfPath = str.indexOf(' ', beginningOfPath)
          return str.slice(0, endOfPath)
        })

        expect(mappedOutputLines).toEqual(expectedOutputLines)
      })

      // TODO: static opt
      test.skip('should prefetch data for static pages', async ({ browser }) => {
        const dataRequests: Array<string | undefined> = []

        await openPage(browser, next, '/node', {
          beforePageLoad(page) {
            page.on('request', (request) => {
              const url = request.url()
              if (/\.json$/.test(url)) {
                dataRequests.push(url.split('/').pop())
              }
            })
          },
        })

        await browser.evaluate('window.beforeNav = 1')

        for (const data of [
          'node-rsc.json',
          'node-rsc-ssg.json',
          'node-rsc-isr.json',
          'node-ssg.json',
        ]) {
          expect(dataRequests).toContain(data)
        }
      })

      test.skip('should support client side navigation to ssr rsc pages', async ({ browser }) => {
        let flightRequest: string | null = null

        await openPage(browser, next, '/node', {
          beforePageLoad(page) {
            page.on('request', (request) => {
              const headers = request.headers()
              if (headers['rsc'] === '1') {
                flightRequest = request.url()
              }
            })
          },
        })

        await browser.locator('#link-node-rsc-ssr').click()

        await expect(browser.locator('body')).toContainText('This is a SSR RSC page.')
        expect(flightRequest).toContain('/node-rsc-ssr')
      })

      test.skip('should support client side navigation to ssg rsc pages', async ({ browser }) => {
        await openPage(browser, next, '/node')

        await browser.locator('#link-node-rsc-ssg').click()
        await expect(browser.locator('body')).toContainText('This is a SSG RSC page.')
      })

      test.skip('should support client side navigation to static rsc pages', async ({
        browser,
      }) => {
        await openPage(browser, next, '/node')

        await browser.locator('#link-node-rsc').click()
        await expect(browser.locator('body')).toContainText('This is a static RSC page.')
      })

      test('should support etag header in the web server', async () => {
        const res = await fetch(next.url + '/edge', {
          headers: {
            // Make sure the result is static so an etag can be generated.
            'User-Agent': 'Googlebot',
          },
        })
        expect(res.headers.get('ETag')).toBeDefined()
      })
    })
  }
})
