// Ported from test/development/app-dir/runtime-error-events/runtime-error-events-lifecycle.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  elementByCss,
  observe,
  waitForError,
  type Observer,
  type RuntimeErrorStateMessage,
} from './runtime-error-events.util.ts'

type MarkedWindow = Window & { __navigationMarker: number }

const readRequestId = (browser: Browser) =>
  browser.evaluate((): string => Reflect.get(self, '__next_r'))

test.describe('runtime-error-events', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/runtime-error-events/runtime-error-events-lifecycle.test.ts',
    setup: { nextConfig: { experimental: { exposeRuntimeErrorsToHMR: true } } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('pushes an initial render failure and resends it after reconnecting', async ({
    browser,
  }) => {
    const observer = await observe(next.url)
    try {
      let reconnect!: () => void
      await openPage(browser, next, '/initial', {
        beforePageLoad(page) {
          return page.routeWebSocket(/\/_next\/hmr/, (client) => {
            const server = client.connectToServer()
            reconnect = () => {
              void server.close()
            }
          })
        },
      })
      const state = await waitForError(
        observer,
        '/initial',
        'initial render failed',
        'default-global'
      )
      expect(state.htmlRequestId).toBe(await readRequestId(browser))
      expect(
        state.errors.find((error) => error.message === 'initial render failed')!.stack
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            file: expect.stringContaining('app/initial/page.tsx'),
          }),
        ])
      )
      await expect(await elementByCss(browser, 'html#__next_error__ h1')).toHaveText(
        'This page couldn’t load',
        {
          timeout: 3_000,
        }
      )
      const previousCount = observer.messages.length
      reconnect()
      await expect(() => {
        expect(observer.messages.slice(previousCount)).toContain(
          expect.objectContaining({
            htmlRequestId: state.htmlRequestId,
            pathname: '/initial',
            errors: expect.arrayContaining([
              expect.objectContaining({
                message: 'initial render failed',
                boundary: expect.objectContaining({ kind: 'default-global' }),
              }),
            ]),
          })
        )
      }).toPass({ timeout: 3_000 })
    } finally {
      observer.close()
    }
  })

  // Keep other /events cases in a separate fixture so they cannot add previews.
  test('identifies two previews at the same pathname and replays state to late observers', async ({
    browser,
  }) => {
    // The source launches a browser of its own for these. e2e has no second
    // context, so open both in the browser that e2e launched.
    await browser.goto('about:blank')
    const liveBrowser = livePage().context().browser()!
    const firstContext = await liveBrowser.newContext()
    const secondContext = await liveBrowser.newContext()
    const observer = await observe(next.url)
    let lateObserver: Observer | undefined
    try {
      const first = await firstContext.newPage()
      const second = await secondContext.newPage()
      await first.goto(`${next.url}/events`)
      await second.goto(`${next.url}/events`)
      const firstId = await first.evaluate((): string => Reflect.get(self, '__next_r'))
      const secondId = await second.evaluate((): string => Reflect.get(self, '__next_r'))
      expect(firstId).not.toBe(secondId)
      await first.locator('#event').click()
      await second.locator('#rejection').click()
      await expect(() => {
        for (const [id, message] of [
          [firstId, 'event failed'],
          [secondId, 'rejection failed'],
        ]) {
          expect(observer.messages).toContain(
            expect.objectContaining({
              pathname: '/events',
              htmlRequestId: id,
              errors: expect.arrayContaining([expect.objectContaining({ message })]),
            })
          )
        }
      }).toPass({ timeout: 3_000 })
      lateObserver = await observe(next.url)
      expect(
        new Set(
          lateObserver.messages
            .filter((state) => state.pathname === '/events')
            .map((state) => state.htmlRequestId)
        )
      ).toEqual(new Set([firstId, secondId]))
      const disconnectOffset = observer.messages.length
      await firstContext.close()
      await expect(() => {
        expect(observer.messages.slice(disconnectOffset)).toContain(
          expect.objectContaining({ htmlRequestId: firstId, errors: [] })
        )
      }).toPass({ timeout: 3_000 })
      lateObserver.close()
      lateObserver = await observe(next.url)
      expect(lateObserver.messages.filter((state) => state.htmlRequestId === firstId)).toEqual([])
      expect(lateObserver.messages).toContain(
        expect.objectContaining({
          htmlRequestId: secondId,
          errors: expect.arrayContaining([
            expect.objectContaining({ message: 'rejection failed' }),
          ]),
        })
      )
    } finally {
      observer.close()
      lateObserver?.close()
      await firstContext.close()
      await secondContext.close()
    }
  })
  test('clears reported errors after an edit', async ({ browser }) => {
    const observer = await observe(next.url)
    const original = await next.call<string>('readFile', 'app/render/page.tsx')
    try {
      await openPage(browser, next, '/render')
      await (await elementByCss(browser, '#throw')).click()
      const state = await waitForError(observer, '/render', 'render failed', 'default-global')
      const previousCount = observer.messages.length
      await next.patchFile(
        'app/render/page.tsx',
        original.replace("throw new Error('render failed')", 'return <p id="fixed">Fixed</p>')
      )
      await expect(() => {
        expect(observer.messages.slice(previousCount)).toContain(
          expect.objectContaining({ clientId: state.clientId, errors: [] })
        )
      }).toPass({ timeout: 3_000 })
      await expect(async () => {
        expect(
          await browser.evaluate(
            () =>
              document.querySelector('#fixed')?.textContent ||
              document.querySelector('#throw')?.textContent ||
              null
          )
        ).toMatch(/Fixed|Throw/)
      }).toPass({ timeout: 3_000 })
    } finally {
      observer.close()
      await next.patchFile('app/render/page.tsx', original)
    }
  })

  test('clears server-only errors without reloading the document', async ({ browser }) => {
    const observer = await observe(next.url)
    const original = await next.call<string>('readFile', 'app/server-console/page.tsx')
    let lateObserver: Observer | undefined
    try {
      await openPage(browser, next, '/server-console')
      const state = await waitForError(
        observer,
        '/server-console',
        'server console failed',
        undefined
      )
      const documentId = await readRequestId(browser)
      const previousCount = observer.messages.length
      await next.patchFile(
        'app/server-console/page.tsx',
        original
          .replace("console.error(new Error('server console failed'))", '')
          .replace('Before edit', 'After edit')
      )
      const content = await elementByCss(browser, '#content')
      await expect(async () => {
        expect(await content.textContent()).toBe('After edit')
        expect(observer.messages.slice(previousCount)).toContain(
          expect.objectContaining({ clientId: state.clientId, errors: [] })
        )
      }).toPass({ timeout: 3_000 })
      expect(await readRequestId(browser)).toBe(documentId)
      lateObserver = await observe(next.url)
      expect(
        lateObserver.messages.filter((message) => message.htmlRequestId === documentId)
      ).toEqual([])

      // Clearing must also reset deduplication so the same error can recur.
      const clearedCount = observer.messages.length
      await next.patchFile('app/server-console/page.tsx', original)
      await expect(() => {
        expect(observer.messages.slice(clearedCount)).toContain(
          expect.objectContaining({
            clientId: state.clientId,
            errors: expect.arrayContaining([
              expect.objectContaining({ message: 'server console failed' }),
            ]),
          })
        )
      }).toPass({ timeout: 3_000 })
    } finally {
      observer.close()
      lateObserver?.close()
      await next.patchFile('app/server-console/page.tsx', original)
    }
  })
  test('republishes current state after client navigation', async ({ browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/navigation/next')
      await openPage(browser, next, '/navigation', { waitHydration: false })
      const marker = await browser.evaluate(() => {
        const win = window as unknown as MarkedWindow
        win.__navigationMarker = Math.random()
        return win.__navigationMarker
      })
      await (await elementByCss(browser, '#log')).click()
      const initial = await waitForError(observer, '/navigation', 'navigation error', undefined)
      observer.messages.length = 0
      await browser.evaluate(() => {
        document.getElementById('navigate')!.click()
        return null
      })
      await expect(() => {
        expect(observer.messages).toContain(
          expect.objectContaining({
            pathname: '/navigation/next',
            clientId: initial.clientId,
            errors: expect.arrayContaining([
              expect.objectContaining({ message: 'navigation error' }),
            ]),
          })
        )
      }).toPass({ timeout: 3_000 })
      expect(
        await browser.evaluate(() => (window as unknown as MarkedWindow).__navigationMarker)
      ).toBe(marker)
    } finally {
      observer.close()
    }
  })
  test('republishes an unchanged empty snapshot on navigation', async ({ browser }) => {
    const observer = await observe(next.url)
    try {
      await openPage(browser, next, '/navigation')
      let initial: RuntimeErrorStateMessage | undefined
      await expect(() => {
        initial = observer.messages.find(
          (state) => state.pathname === '/navigation' && state.errors.length === 0
        )
        expect(initial).toBeDefined()
      }).toPass({ timeout: 3_000 })
      observer.messages.length = 0
      await (await elementByCss(browser, '#navigate')).click()
      await expect(() => {
        expect(observer.messages).toContain(
          expect.objectContaining({
            pathname: '/navigation/next',
            clientId: initial!.clientId,
            errors: [],
          })
        )
      }).toPass({ timeout: 3_000 })
    } finally {
      observer.close()
    }
  })
})
