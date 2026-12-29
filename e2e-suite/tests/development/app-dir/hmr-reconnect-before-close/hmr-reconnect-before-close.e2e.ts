// Ported from test/development/app-dir/hmr-reconnect-before-close/hmr-reconnect-before-close.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

type WebSocketRoute = Parameters<Parameters<LivePage['routeWebSocket']>[1]>[0]

test.describe('hmr-reconnect-before-close', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/hmr-reconnect-before-close/hmr-reconnect-before-close.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('keeps updating a page that reconnected before the server handled its old socket closing', async ({
    browser,
  }) => {
    const sockets: {
      id: string | null
      page: WebSocketRoute
      server: WebSocketRoute
      // The server sent a message on the socket, so it registered it.
      connected: boolean
      serverClosed: boolean
    }[] = []
    let documents = 0
    await openPage(browser, next, '/', {
      async beforePageLoad(page) {
        page.on('request', (request) => {
          if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
            documents++
          }
        })
        await page.routeWebSocket(/\/_next\/hmr/, (pageSide) => {
          const serverSide = pageSide.connectToServer()
          const socket = {
            id: new URL(pageSide.url()).searchParams.get('id'),
            page: pageSide,
            server: serverSide,
            connected: false,
            serverClosed: false,
          }
          serverSide.onMessage((message) => {
            socket.connected = true
            pageSide.send(message)
          })
          // Closing one side doesn't close the other.
          serverSide.onClose(() => {
            socket.serverClosed = true
          })
          pageSide.onClose(() => {})
          sockets.push(socket)
        })
      },
    })
    await expect(browser.locator('#value')).toHaveText('one')
    await expect(() => {
      expect(sockets.length).toBe(1)
      expect(sockets[0].connected).toBe(true)
    }).toPass({ timeout: 3_000 })

    // The page's socket closes, and the page reconnects before the server
    // handles the old one closing.
    await sockets[0].page.close()
    await expect(() => {
      expect(sockets.length).toBe(2)
      expect(sockets[1].connected).toBe(true)
    }).toPass({ timeout: 3_000 })
    expect(sockets[0].id).toBeTruthy()
    expect(sockets[1].id).toBe(sockets[0].id)

    await sockets[0].server.close()
    await expect.poll(() => sockets[0].serverClosed, { timeout: 3_000 }).toBe(true)
    // Round-trip the server event loop after the close handshake so the
    // server's socket close listener has run before the edit.
    expect((await fetch(next.url + '/')).status).toBe(200)

    await next.patchFile('app/value.ts', `export const value = 'two'\n`)
    await expect(browser.locator('#value')).toHaveText('two', { timeout: 3_000 })
    expect(documents).toBe(1)
  })
})
