// Ported from test/development/basic/allowed-dev-origins.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import http from 'http'
import net from 'net'
import os from 'os'
import { createNextApp, fileRef, type NextApp } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'

const { fetchViaHTTP, fetchViaRawHttp, findPort } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

const appPort = (next: NextApp) => new URL(next.url).port

async function createHostServer() {
  const server = http.createServer((req, res) => {
    res.end(`
      <html>
        <head>
          <title>testing cross-site</title> 
        </head>
        <body></body>
      </html>
    `)
  })

  const port = await findPort()
  await new Promise<void>((res) => {
    server.listen(port, () => res())
  })

  return {
    server,
    port,
  }
}

// A host that is neither loopback nor allowlisted, for header-only requests.
const NON_LOOPBACK_HOST = '192.168.0.10'

const bundledAllowedDevOriginsDoc =
  'node_modules/next/dist/docs/app/api-reference/config/next-config-js/allowedDevOrigins.md'

// The dev server listens on all interfaces in tests, so it can also be opened
// through a non-loopback address of this machine. Browsers send that address
// as the page's origin, which is neither loopback nor allowlisted.
function getNonLoopbackAddress(): string {
  for (const addresses of Object.values(os.networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) {
        return address.address
      }
    }
  }
  throw new Error('Expected a non-loopback IPv4 address for this machine')
}

// Sends a WebSocket upgrade request and resolves with the raw response head.
function requestWebSocketUpgrade(
  appPort: string | number,
  path: string,
  origin: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(Number(appPort), '127.0.0.1', () => {
      socket.write(
        [
          `GET ${path} HTTP/1.1`,
          `Host: 127.0.0.1:${appPort}`,
          'Connection: Upgrade',
          'Upgrade: websocket',
          'Sec-WebSocket-Version: 13',
          'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
          `Origin: ${origin}`,
          '',
          '',
        ].join('\r\n')
      )
    })
    let response = ''
    socket.setEncoding('utf8')
    socket.on('data', (chunk) => {
      response += chunk
    })
    socket.on('end', () => resolve(response))
    socket.on('close', () => resolve(response))
    socket.on('error', reject)
  })
}

function withBasePath(basePath: string, path: string) {
  return `${basePath}${path}`
}

function getImageOptimizerPath(basePath: string) {
  return withBasePath(
    basePath,
    `/_next/image?url=${encodeURIComponent(withBasePath(basePath, '/image.png'))}&w=256&q=75`
  )
}

function requestInternalDevScript(
  appPort: string | number,
  basePath: string,
  options: { referer?: string } = {}
) {
  // Global fetch computes the Sec-Fetch-* headers itself and overrides user
  // values, so these requests use a raw HTTP request.
  return fetchViaRawHttp(appPort, withBasePath(basePath, '/_next/static/chunks/pages/_app.js'), {
    headers: {
      ...(options.referer ? { referer: options.referer } : {}),
      'sec-fetch-mode': 'no-cors',
      'sec-fetch-site': 'cross-site',
    },
  })
}

function requestInternalDevMiddleware(appPort: string | number, basePath: string, origin: string) {
  return fetchViaHTTP(
    appPort,
    withBasePath(basePath, '/__nextjs_disable_dev_indicator'),
    undefined,
    {
      method: 'POST',
      headers: {
        origin,
      },
    }
  )
}

async function expectBlockedDevResourceMessage(
  next: NextApp,
  options: {
    resourcePath: string
    source?: string
    suggestionHost?: string
    unknownSource?: true
    opaqueOrigin?: true
  }
) {
  // I/O may not be flushed immediately, so retry until we see the message in the output.
  await expect
    .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
    .toContain(options.resourcePath)
  const output = await next.get<string>('cliOutput')
  expect(output).toContain(
    'Cross-origin access to Next.js dev resources is blocked by default for safety.'
  )
  expect(output).toContain(bundledAllowedDevOriginsDoc)

  if (options.opaqueOrigin) {
    expect(output).toContain('from a privacy-sensitive or opaque origin')
    expect(output).not.toContain("allowedDevOrigins: ['null']")
    return
  }

  if (options.unknownSource) {
    expect(output).toContain('from an unknown source')
    expect(output).toContain('This request did not include an allowlistable source host.')
    return
  }

  expect(output).toContain(`from "${options.source}"`)
  expect(output).toContain(
    'To allow this host in development, add it to "allowedDevOrigins" in next.config.js and restart the dev server:'
  )
  expect(output).toContain(`allowedDevOrigins: ['${options.suggestionHost ?? options.source}']`)
}

for (const basePath of ['', '/docs']) {
  test.describe(`allowed-dev-origins, basePath: "${basePath}"`, () => {
    test.describe('default blocking', () => {
      const next = createNextApp({
        source: 'test/development/basic/allowed-dev-origins.test.ts',
        setup: {
          files: {
            pages: fileRef('misc/pages'),
            public: fileRef('misc/public'),
          },
          nextConfig: {
            basePath,
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test.beforeAll(async () => {
        // render 404 page to generate
        // "/_next/static/chunks/pages/_app.js"
        // we need this because not found static assets
        // served as plain text 404 instead of HTML.
        await (await fetch(next.url + withBasePath(basePath, '/404'))).text()

        await expect(async () => {
          // make sure host server is running
          const res = await fetchViaHTTP(
            appPort(next),
            withBasePath(basePath, '/_next/static/chunks/pages/_app.js')
          )
          expect(res.status).toBe(200)
        }).toPass({ timeout: 3_000 })
      })

      test('should block WebSocket from cross-site', async ({ browser }) => {
        const { server, port } = await createHostServer()
        try {
          const websocketSnippet = `(() => {
              const statusEl = document.createElement('p')
              statusEl.id = 'status'
              document.querySelector('body').appendChild(statusEl)
  
              const ws = new WebSocket("${next.url}${withBasePath(basePath, '/_next/hmr')}")
              
              ws.addEventListener('error', (err) => {
                statusEl.innerText = 'error'
              })
              ws.addEventListener('open', () => {
                statusEl.innerText = 'connected'
              })
            })()`

          await openPage(browser, next, '/about', {
            baseUrl: `http://127.0.0.1:${port}`,
            permissions: ['local-network-access'],
          })

          // ensure different host is blocked
          await browser.goto(`https://example.vercel.sh/`)
          await browser.evaluate(websocketSnippet)
          await browser.locator('#status').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('#status').first()).toHaveText('error', { timeout: 3_000 })

          await expectBlockedDevResourceMessage(next, {
            resourcePath: withBasePath(basePath, '/_next/hmr'),
            source: 'example.vercel.sh',
          })
        } finally {
          server.close()
        }
      })

      test('should block loading scripts from cross-site', async () => {
        const port = await findPort()

        const nonLoopbackRes = await requestInternalDevScript(appPort(next), basePath, {
          referer: `http://${NON_LOOPBACK_HOST}:${port}/about`,
        })
        expect(nonLoopbackRes.status).toBe(403)

        const differentHostRes = await requestInternalDevScript(appPort(next), basePath, {
          referer: 'https://example.vercel.sh/about',
        })
        expect(differentHostRes.status).toBe(403)

        await expectBlockedDevResourceMessage(next, {
          resourcePath: withBasePath(basePath, '/_next/static/chunks/pages/_app.js'),
          source: 'example.vercel.sh',
        })
      })

      test('should block loading internal middleware from cross-site', async () => {
        const port = await findPort()

        const nonLoopbackRes = await requestInternalDevMiddleware(
          appPort(next),
          basePath,
          `http://${NON_LOOPBACK_HOST}:${port}`
        )
        expect(nonLoopbackRes.status).toBe(403)

        const differentHostRes = await requestInternalDevMiddleware(
          appPort(next),
          basePath,
          'https://example.vercel.sh'
        )
        expect(differentHostRes.status).toBe(403)

        await expectBlockedDevResourceMessage(next, {
          resourcePath: withBasePath(basePath, '/__nextjs_disable_dev_indicator'),
          source: 'example.vercel.sh',
        })
      })

      test('should reject blocked WebSocket upgrades with an HTTP 403 response', async () => {
        const response = await requestWebSocketUpgrade(
          appPort(next),
          withBasePath(basePath, '/_next/hmr'),
          'https://example.vercel.sh'
        )
        expect(response).toMatch(/^HTTP\/1\.1 403 Forbidden\r\n/)
      })

      test('should connect HMR when the dev server is opened at 127.0.0.1', async ({ browser }) => {
        await openPage(browser, next, withBasePath(basePath, '/about'), {
          baseUrl: `http://127.0.0.1:${appPort(next)}`,
          recordLogs: true,
        })

        await expect(async () => {
          const logs = await browserLogs(browser)
          expect(logs).toContain({
            source: 'log',
            message: '[HMR] connected',
          })
        }).toPass({ timeout: 3_000 })
        expect(await browser.evaluate('window.__NEXT_HYDRATED')).toBe(true)
        expect(await next.get<string>('cliOutput')).not.toContain('from "127.0.0.1"')
      })

      test('should allow dev WebSocket from a page served on another loopback port', async ({
        browser,
      }) => {
        const { server, port } = await createHostServer()
        try {
          await openPage(browser, next, '/about', {
            baseUrl: `http://127.0.0.1:${port}`,
            permissions: ['local-network-access'],
          })
          await browser.evaluate(`(() => {
            const statusEl = document.createElement('p')
            statusEl.id = 'status'
            document.querySelector('body').appendChild(statusEl)

            const ws = new WebSocket("${next.url}${withBasePath(basePath, '/_next/hmr')}")

            ws.addEventListener('error', () => {
              statusEl.innerText = 'error'
            })
            ws.addEventListener('open', () => {
              statusEl.innerText = 'connected'
            })
          })()`)
          await browser.locator('#status').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('#status').first()).toHaveText('connected', {
            timeout: 3_000,
          })
        } finally {
          server.close()
        }
      })

      test('should allow requests from loopback IP origins', async () => {
        const port = await findPort()

        for (const host of ['127.0.0.1', '[::1]']) {
          const middlewareRes = await requestInternalDevMiddleware(
            appPort(next),
            basePath,
            `http://${host}:${port}`
          )
          expect(middlewareRes.status).toBe(204)

          const scriptRes = await requestInternalDevScript(appPort(next), basePath, {
            referer: `http://${host}:${port}/about`,
          })
          expect(scriptRes.status).toBe(200)
        }

        expect(await next.get<string>('cliOutput')).not.toContain('from "127.0.0.1"')
        expect(await next.get<string>('cliOutput')).not.toContain('from "[::1]"')
      })

      test('should log a browser console error when the HMR connection is blocked', async ({
        browser,
      }) => {
        const host = getNonLoopbackAddress()
        await openPage(browser, next, withBasePath(basePath, '/about'), {
          baseUrl: `http://${host}:${appPort(next)}`,
          recordLogs: true,
        })

        await expect(async () => {
          const logs = await browserLogs(browser)
          const errors = logs.filter(
            (log) => log.source === 'error' && log.message.includes('allowedDevOrigins')
          )
          expect(errors).toHaveLength(1)
          expect(errors[0].message).toContain(`"${host}"`)
          expect(errors[0].message).toContain(bundledAllowedDevOriginsDoc)
        }).toPass({ timeout: 3_000 })

        await expectBlockedDevResourceMessage(next, {
          resourcePath: withBasePath(basePath, '/_next/hmr'),
          source: host,
        })
      })

      test('should allow requests from multi-level localhost subdomains', async () => {
        const res = await requestInternalDevMiddleware(
          appPort(next),
          basePath,
          'https://sub.app.localhost'
        )
        expect(res.status).not.toBe(403)
      })
      test('should allow same-site requests without an origin header', async () => {
        const res = await fetchViaHTTP(
          appPort(next),
          withBasePath(basePath, '/_next/static/chunks/pages/_app.js')
        )
        expect(res.status).toBe(200)
      })
    })

    test.describe('configured but not allowlisted origins', () => {
      const next = createNextApp({
        source: 'test/development/basic/allowed-dev-origins.test.ts',
        setup: {
          files: {
            pages: fileRef('misc/pages'),
            public: fileRef('misc/public'),
          },
          nextConfig: {
            basePath,
            allowedDevOrigins: [NON_LOOPBACK_HOST],
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test.beforeAll(async () => {
        await (await fetch(next.url + withBasePath(basePath, '/404'))).text()

        await expect(async () => {
          const res = await fetchViaHTTP(
            appPort(next),
            withBasePath(basePath, '/_next/static/chunks/pages/_app.js')
          )
          expect(res.status).toBe(200)
        }).toPass({ timeout: 3_000 })
      })

      test('should block websocket requests from configured but non-allowlisted hosts', async ({
        browser,
      }) => {
        const { server, port } = await createHostServer()
        try {
          const websocketSnippet = `(() => {
              const statusEl = document.createElement('p')
              statusEl.id = 'status'
              document.querySelector('body').appendChild(statusEl)

              const ws = new WebSocket("${next.url}${withBasePath(basePath, '/_next/hmr')}")

              ws.addEventListener('error', () => {
                statusEl.innerText = 'error'
              })
              ws.addEventListener('open', () => {
                statusEl.innerText = 'connected'
              })
            })()`

          await openPage(browser, next, '/about', {
            baseUrl: `http://127.0.0.1:${port}`,
            permissions: ['local-network-access'],
          })
          await browser.goto(`https://example.vercel.sh/`)
          await browser.evaluate(websocketSnippet)
          await browser.locator('#status').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('#status').first()).toHaveText('error', { timeout: 3_000 })
        } finally {
          server.close()
        }
      })

      test('should block no-cors requests from configured but non-allowlisted hosts', async () => {
        const res = await requestInternalDevScript(appPort(next), basePath, {
          referer: 'https://example.vercel.sh/about',
        })
        expect(res.status).toBe(403)
      })
    })

    test.describe('configured allowed origins', () => {
      const next = createNextApp({
        source: 'test/development/basic/allowed-dev-origins.test.ts',
        setup: {
          files: {
            pages: fileRef('misc/pages'),
            public: fileRef('misc/public'),
          },
          nextConfig: {
            basePath,
            allowedDevOrigins: [NON_LOOPBACK_HOST, 'example.vercel.sh'],
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test.beforeAll(async () => {
        // render 404 page to generate
        // "/_next/static/chunks/pages/_app.js"
        // since we haven't built any paths by this point
        // causing this chunk to not be written to disk yet
        await (await fetch(next.url + withBasePath(basePath, '/404'))).text()

        await expect(async () => {
          // make sure host server is running
          const res = await fetchViaHTTP(
            appPort(next),
            withBasePath(basePath, '/_next/static/chunks/pages/_app.js')
          )
          expect(res.status).toBe(200)
        }).toPass({ timeout: 3_000 })
      })

      test('should allow dev WebSocket from configured cross-site', async ({ browser }) => {
        const { server, port } = await createHostServer()
        try {
          const websocketSnippet = `(() => {
              const statusEl = document.createElement('p')
              statusEl.id = 'status'
              document.querySelector('body').appendChild(statusEl)
  
              const ws = new WebSocket("${next.url}${withBasePath(basePath, '/_next/hmr')}")
              
              ws.addEventListener('error', (err) => {
                statusEl.innerText = 'error'
              })
              ws.addEventListener('open', () => {
                statusEl.innerText = 'connected'
              })
            })()`

          // ensure direct port with mismatching port is allowed when configured
          await openPage(browser, next, '/about', {
            baseUrl: `http://127.0.0.1:${port}`,
            permissions: ['local-network-access'],
          })
          await browser.evaluate(websocketSnippet)
          await browser.locator('#status').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('#status').first()).toHaveText('connected', {
            timeout: 3_000,
          })

          // ensure different host is allowed when configured
          await browser.goto(`https://example.vercel.sh/`)
          await browser.evaluate(websocketSnippet)
          await browser.locator('#status').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('#status').first()).toHaveText('connected', {
            timeout: 3_000,
          })
        } finally {
          server.close()
        }
      })

      test('should allow loading scripts from configured cross-site', async () => {
        const port = await findPort()

        const configuredHostRes = await requestInternalDevScript(appPort(next), basePath, {
          referer: `http://${NON_LOOPBACK_HOST}:${port}/about`,
        })
        expect(configuredHostRes.status).toBe(200)

        const differentHostRes = await requestInternalDevScript(appPort(next), basePath, {
          referer: 'https://example.vercel.sh/about',
        })
        expect(differentHostRes.status).toBe(200)
      })

      test('should block no-cors requests without a referer even when origins are configured', async () => {
        const res = await requestInternalDevScript(appPort(next), basePath)
        expect(res.status).toBe(403)

        await expectBlockedDevResourceMessage(next, {
          resourcePath: withBasePath(basePath, '/_next/static/chunks/pages/_app.js'),
          unknownSource: true,
        })
      })

      test('should allow loading internal middleware from configured cross-site', async () => {
        const port = await findPort()

        const configuredHostRes = await requestInternalDevMiddleware(
          appPort(next),
          basePath,
          `http://${NON_LOOPBACK_HOST}:${port}`
        )
        expect(configuredHostRes.status).toBe(204)

        const differentHostRes = await requestInternalDevMiddleware(
          appPort(next),
          basePath,
          'https://example.vercel.sh'
        )
        expect(differentHostRes.status).toBe(204)
      })

      test('should load images regardless of allowed origins', async ({ browser }) => {
        const { server, port } = await createHostServer()
        try {
          await openPage(browser, next, '/about', {
            baseUrl: `http://127.0.0.1:${port}`,
            permissions: ['local-network-access'],
          })

          const imageSnippet = `(() => {
            const statusEl = document.createElement('p')
            statusEl.id = 'status'
            document.querySelector('body').appendChild(statusEl)

            const image = document.createElement('img')
            image.src = "${next.url}${getImageOptimizerPath(basePath)}"
            document.querySelector('body').appendChild(image)
            image.onload = () => {
              statusEl.innerText = 'OK'
            }
            image.onerror = () => {
              statusEl.innerText = 'Unauthorized'
            }
          })()`

          await browser.evaluate(imageSnippet)

          await browser.locator('#status').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('#status').first()).toHaveText('OK', { timeout: 3_000 })
        } finally {
          server.close()
        }
      })

      test('blocks cross-site requests from privacy-sensitive origins', async ({ browser }) => {
        const server = http.createServer((req, res) => {
          res.appendHeader('Content-Security-Policy', 'sandbox allow-scripts')
          res.end(`
            <html>
              <head>
                <title>testing cross-site privacy-sensitive</title> 
              </head>
              <body>
                <script>
                  (() => {
                    const statusEl = document.createElement('p')
                    statusEl.id = 'status'
                    document.querySelector('body').appendChild(statusEl)
        
                    const ws = new WebSocket("${next.url}${withBasePath(basePath, '/_next/hmr')}")
                    
                    ws.addEventListener('error', (err) => {
                      statusEl.innerText = 'error'
                    })
                    ws.addEventListener('open', () => {
                      statusEl.innerText = 'connected'
                    })
                  })()
                </script>
              </body>
            </html>
          `)
        })

        const port = await findPort()
        await new Promise<void>((res) => {
          server.listen(port, () => res())
        })

        try {
          await openPage(browser, next, '/', {
            baseUrl: `http://127.0.0.1:${port}`,
            permissions: ['local-network-access'],
          })

          await browser.locator('#status').first().waitFor({ timeout: 5_000 })
          await expect(browser.locator('#status').first()).toHaveText('error', { timeout: 3_000 })

          await expectBlockedDevResourceMessage(next, {
            resourcePath: withBasePath(basePath, '/_next/hmr'),
            opaqueOrigin: true,
          })
        } finally {
          await new Promise<void>((res) => {
            server.close(() => {
              res()
            })
          })
        }
      })
    })
  })
}
