// Ported from test/development/app-dir/runtime-error-events/runtime-error-events.util.ts
import { createRequire } from 'node:module'
import type { Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { RuntimeErrorStateMessage } from 'next/dist/server/dev/hot-reloader-types.js'

interface Socket {
  on(event: 'message', listener: (data: Buffer) => void): void
  once(event: 'error', listener: (error: Error) => void): void
  once(event: 'pong', listener: () => void): void
  send(data: string): void
  ping(): void
  terminate(): void
}

// The repo has no types for `ws`.
const WebSocket: new (url: string) => Socket = createRequire(import.meta.url)('ws')

export type { RuntimeErrorStateMessage }
export type Observer = Awaited<ReturnType<typeof observe>>

export async function observe(url: string) {
  const socket = new WebSocket(`${url.replace(/^http/, 'ws')}/_next/hmr`)
  const messages: RuntimeErrorStateMessage[] = []
  await new Promise<void>((resolve, reject) => {
    socket.once('error', reject)
    socket.on('message', (data) => {
      let message
      try {
        message = JSON.parse(data.toString())
      } catch {
        return
      }
      if (message.type === 'runtimeErrors') {
        messages.push(message)
      }
      if (message.type === 'sync') {
        resolve()
      }
    })
  })
  return { messages, socket, close: () => socket.terminate() }
}

export async function waitForError(
  observer: Observer,
  pathname: string,
  message: string,
  boundary: string | undefined,
  fatal = boundary === 'default-global' || boundary === 'custom-global'
) {
  let found: RuntimeErrorStateMessage | undefined
  await expect(() => {
    found = observer.messages.find(
      (state) =>
        state.pathname === pathname &&
        state.errors.some(
          (error) =>
            error.message === message &&
            error.fatal === fatal &&
            (boundary === undefined
              ? error.boundary === undefined
              : error.boundary?.kind === boundary)
        )
    )
    expect(found).toBeDefined()
  }).toPass({ timeout: 3_000 })
  return found!
}

/** `browser.elementByCss()`: the first match, once it is visible. */
export async function elementByCss(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element
}
