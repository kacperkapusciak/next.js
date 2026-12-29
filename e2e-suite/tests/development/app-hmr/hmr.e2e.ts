// Ported from test/development/app-hmr/hmr.test.ts
import { AsyncResource } from 'node:async_hooks'
import { setTimeout } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import { elementText, expectText } from '../app-dir/element.util.ts'

const envFile = '.env.development.local'

test.describe(`app-dir-hmr`, () => {
  const next = createNextApp({
    source: 'test/development/app-hmr/hmr.test.ts',
    setup: { files: fileRef('fixtures/default-template'), patchFileDelay: 1000 },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('filesystem changes', () => {
    test(
      'reloads the page if the server advanced while the client was disconnected',
      { skip: forceGate('turbopack') },
      async ({ browser }) => {
        const componentPath = 'app/hmr-reconnect/page.js'
        const originalComponent = await next.call<string>('readFile', componentPath)
        let forwardHmrTraffic = true
        let deliveredVersion: string | undefined
        let droppedVersion: string | undefined
        let reconnectHmr = () => {}
        const subscriptionHashes: Array<string | undefined> = []

        const getHmrValue = (browser: Browser) =>
          browser.evaluate(`document.querySelector('#hmr-value')?.textContent ?? null`)

        try {
          await openPage(browser, next, '/hmr-reconnect', {
            async beforePageLoad(page) {
              await page.routeWebSocket(/\/_next\/hmr/, (clientSocket) => {
                const serverSocket = clientSocket.connectToServer()
                function connectServerSocket() {
                  serverSocket.onMessage((message) => {
                    if (typeof message === 'string') {
                      const update = JSON.parse(message)
                      if (update.type === 'turbopack-message') {
                        if (forwardHmrTraffic) deliveredVersion = update.hmrVersion
                        else droppedVersion = update.hmrVersion
                      }
                    }
                    if (forwardHmrTraffic) clientSocket.send(message)
                  })
                }
                connectServerSocket()
                clientSocket.onMessage((message) => {
                  if (typeof message === 'string') {
                    const parsed = JSON.parse(message)
                    if (parsed.type === 'turbopack-subscribe') {
                      subscriptionHashes.push(parsed.hmrVersion)
                    }
                  }
                  serverSocket.send(message)
                })
                reconnectHmr = () => serverSocket.close()
              })
            },
          })
          await expect(async () => {
            expect(await getHmrValue(browser)).toBe('Initial')
          }).toPass({ timeout: 3_000 })

          await next.patchFile(componentPath, originalComponent.replace('Initial', 'First edit'))
          await expect(async () => {
            expect(await getHmrValue(browser)).toBe('First edit')
          }).toPass({ timeout: 3_000 })
          await browser.evaluate(`window.__hmrTestDocument = true`)

          const clientVersion = deliveredVersion
          expect(clientVersion).toBeDefined()
          forwardHmrTraffic = false
          await next.patchFile(componentPath, originalComponent.replace('Initial', 'Second edit'))
          // Dropping a 'building' frame doesn't mean the server has advanced.
          await expect(async () => {
            expect(droppedVersion).toBeDefined()
            expect(droppedVersion).not.toBe(clientVersion)
          }).toPass({ timeout: 10_000 })
          expect(await getHmrValue(browser)).not.toBe('Second edit')
          expect(await browser.evaluate(`window.__hmrTestDocument`)).toBe(true)

          subscriptionHashes.length = 0
          forwardHmrTraffic = true
          reconnectHmr()
          await expect(async () => {
            expect(subscriptionHashes).toContain(clientVersion)
          }).toPass({ timeout: 3_000 })
          await expect(async () => {
            expect(await getHmrValue(browser)).toBe('Second edit')
          }).toPass({ timeout: 10_000 })
          expect(await browser.evaluate(`window.__hmrTestDocument === undefined`)).toBe(true)
        } finally {
          await next.patchFile(componentPath, originalComponent)
        }
      }
    )

    // Only Turbopack's dev server sends `built` for the compilations a
    // navigation triggers.
    test(
      'does not repeat the Fast Refresh log on navigation after an edit',
      { skip: forceGate('turbopack') },
      async ({ browser }) => {
        const componentPath = 'app/fast-refresh-log/message.js'
        const websocketFrames: Array<string | Buffer> = []
        await openPage(browser, next, '/fast-refresh-log', {
          recordLogs: true,
          beforePageLoad(page) {
            page.on('websocket', (ws) => {
              ws.on('framereceived', ({ payload }) => void websocketFrames.push(payload))
            })
          },
        })
        await browser.evaluate('window.__TEST_NO_RELOAD = true')

        const countLogs = async (message: string) =>
          (await browserLogs(browser)).filter((log) => log.message.includes(message)).length
        const countBuiltMessages = () =>
          websocketFrames.filter(
            (payload) => typeof payload === 'string' && payload.includes('"type":"built"')
          ).length
        const navigateAwayAndBack = async () => {
          await browser.locator('#to-other').first().click()
          await browser.locator('#other').first().waitFor({ timeout: 10_000 })
          await browser.locator('#to-home').first().click()
          await browser.locator('#message').first().waitFor({ timeout: 10_000 })
        }

        // Compile both routes before the edit.
        await navigateAwayAndBack()

        await next.patchFile(
          componentPath,
          (content) => content!.replace('Initial', 'Edited'),
          AsyncResource.bind(async () => {
            await expectText(browser, '#message', 'Edited')

            const builtMessagesBeforeNavigation = countBuiltMessages()
            for (let i = 0; i < 3; i++) {
              await navigateAwayAndBack()
            }
            // Navigating triggers compilations that finish too quickly for the
            // dev server to send `building`, so the client only gets `built`.
            await expect(async () => {
              expect(countBuiltMessages()).toBeGreaterThan(builtMessagesBeforeNavigation)
            }).toPass({ timeout: 3_000 })
            // Round-trip to the page so console messages logged while handling
            // those `built` messages have been delivered.
            await browser.evaluate('1')

            // Every `done` log belongs to a `rebuilding` log. A `done` log on
            // its own replays an update that was already reported.
            await expect(async () => {
              expect(await countLogs('[Fast Refresh] done in')).toBe(
                await countLogs('[Fast Refresh] rebuilding')
              )
            }).toPass({ timeout: 3_000 })
          })
        )

        expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toBe(true)
      }
    )

    test('should not continously poll when hitting a not found page', async ({ browser }) => {
      let requestCount = 0

      await openPage(browser, next, '/does-not-exist', {
        beforePageLoad(page) {
          page.on('request', (request) => {
            const url = new URL(request.url())
            if (url.pathname === '/does-not-exist') {
              requestCount++
            }
          })
        },
      })
      const body = await elementText(browser, 'body')
      expect(body).toContain('404')

      await setTimeout(3000)

      expect(requestCount).toBe(1)
    })

    test('should not break when renaming a folder', async ({ browser }) => {
      await openPage(browser, next, '/folder')
      const text = await elementText(browser, 'h1')
      expect(text).toBe('Hello')

      // Rename folder
      await next.call('renameFolder', 'app/folder', 'app/folder-renamed')

      try {
        // Should be 404 in a few seconds
        await expect(async () => {
          const body = await elementText(browser, 'body')
          expect(body).toContain('404')
        }).toPass({ timeout: 3_000 })

        // The new page should be rendered
        await expect(async () => {
          const newHTML = await fetch(next.url + '/folder-renamed').then((res) => res.text())
          expect(newHTML).toContain('Hello')
        }).toPass({ timeout: 10_000 })

        expect(await next.get<string>('cliOutput')).not.toContain('FATAL')
      } finally {
        // Rename it back
        await next.call('renameFolder', 'app/folder-renamed', 'app/folder')
      }
    })

    test('should update server components after navigating to a page with a different runtime', async ({
      browser,
    }) => {
      await openPage(browser, next, '/env/node')
      expect(await elementText(browser, 'p')).toBe('mac')

      await openPage(browser, next, '/env/edge', { waitHydration: false })
      await browser.evaluate('window.__TEST_NO_RELOAD = true')
      expect(await elementText(browser, 'p')).toBe('mac')

      const outputIndex = (await next.get<string>('cliOutput')).length
      await next.patchFile(
        envFile,
        'MY_DEVICE="ipad"',
        AsyncResource.bind(async () => {
          await expect(async () => {
            expect((await next.get<string>('cliOutput')).slice(outputIndex)).toContain('Reload env')
          }).toPass({ timeout: 10_000 })

          // use an extra-long timeout since the environment reload can be a
          // little slow (especially on overloaded CI servers)
          await expectText(browser, 'p', 'ipad', 5000)

          expect(await browser.evaluate('window.__TEST_NO_RELOAD === true')).toBe(true)
        })
      )

      // ensure it's restored back to "mac" before the next test
      await expectText(browser, 'p', 'mac')

      expect(await next.get<string>('cliOutput')).not.toContain('FATAL')
    })

    test('should have no unexpected action error for hmr', async () => {
      expect(await next.get<string>('cliOutput')).not.toContain('Unexpected action')
    })

    test('can navigate cleanly to a page that requires a change in the Webpack runtime', async ({
      browser,
    }) => {
      // This isn't a very accurate test since the Webpack runtime is somewhat an implementation detail.
      // To ensure this is still valid, check the `*/webpack.*.hot-update.js` network response content when the navigation is triggered.
      // If there is new functionality added, the test is still valid.
      // If not, the test doesn't cover anything new.
      // TODO: Enforce console.error assertions or MPA navigation assertions in all tests instead.
      await openPage(browser, next, '/bundler-runtime-changes', { recordLogs: true })
      await browser.evaluate('window.__TEST_NO_RELOAD = true')

      await browser.locator('a').first().click()
      await browser
        .locator('[data-testid="new-runtime-functionality-page"]')
        .first()
        .waitFor({ state: 'attached', timeout: 10_000 })

      const logs = await browserLogs(browser)
      // TODO: Should assert on all logs but these are cluttered with logs from our test utils (e.g. playwright tracing or webdriver)
      // Turbopack sends no client update for this navigation, and only logs a no-op rebuild when
      // compiling the page takes longer than its suppression delay.
      if (!isTurbopack) {
        expect(logs).toEqual(
          expect.arrayContaining([
            {
              message: expect.stringContaining('[Fast Refresh] done in'),
              source: 'log',
            },
          ])
        )
      }
      expect(logs).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            source: 'error',
          }),
        ])
      )
      // No MPA navigation triggered
      expect(await browser.evaluate('window.__TEST_NO_RELOAD')).toEqual(true)

      expect(await next.get<string>('cliOutput')).not.toContain('FATAL')
    })
  })
})
