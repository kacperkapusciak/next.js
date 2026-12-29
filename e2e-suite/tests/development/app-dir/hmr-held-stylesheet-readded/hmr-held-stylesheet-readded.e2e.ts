// Ported from test/development/app-dir/hmr-held-stylesheet-readded/hmr-held-stylesheet-readded.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The fix is in the Turbopack HMR client runtime.
test.describe('hmr-held-stylesheet-readded', { skip: forceGate('turbopack') }, () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/hmr-held-stylesheet-readded/hmr-held-stylesheet-readded.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('applies a stylesheet that was removed and added again while updates were held', async ({
    browser,
  }) => {
    // The number of errors in each update result the page was sent.
    const builds: number[] = []
    const heldCssBatches: string[][] = []
    await openPage(browser, next, '/', {
      beforePageLoad(page) {
        page.on('websocket', (ws) => {
          ws.on('framereceived', ({ payload }) => {
            if (typeof payload !== 'string' || !payload.startsWith('{')) return
            const message = JSON.parse(payload)
            if (message.type === 'built') builds.push(message.errors.length)
            if (message.type === 'turbopack-message' && Array.isArray(message.data)) {
              const cssUpdates = message.data.flatMap(
                (update: {
                  type?: string
                  instruction?: {
                    chunks?: Record<string, { type: string }>
                  }
                }) =>
                  update.type === 'partial'
                    ? Object.entries(update.instruction?.chunks ?? {})
                        .filter(([path]) => path.endsWith('.css'))
                        .map(([, change]) => change.type)
                    : []
              )
              if (cssUpdates.length > 0) heldCssBatches.push(cssUpdates)
            }
          })
        })
      },
    })
    const color = () =>
      browser.evaluate<string>(`getComputedStyle(document.getElementById('text')).color`)
    await expect.poll(color, { timeout: 3_000 }).toBe('rgb(255, 0, 0)')

    const page = await next.call<string>('readFile', 'app/page.tsx')
    const broken = (source: string) => `import './missing'\n${source}`
    const withoutStyles = page.replace("import './styles.css'\n", '')

    // Errors hold the page's updates until they are fixed.
    const buildsBefore = builds.length
    await next.patchFile('app/page.tsx', broken(page))
    await expect
      .poll(() => builds.slice(buildsBefore).some((errors) => errors > 0), { timeout: 3_000 })
      .toBe(true)

    // While errors block RSC notifications, `Compiled in` is only logged after
    // `sendTurbopackMessage` queues a client HMR update. Wait for the delete
    // and re-add updates to be queued separately before fixing the error.
    const readOutput = () => next.get<string>('cliOutput')
    let outputBefore = (await readOutput()).length
    await next.patchFile('app/page.tsx', broken(withoutStyles))
    await expect
      .poll(async () => (await readOutput()).slice(outputBefore), { timeout: 3_000 })
      .toContain('Compiled in ')
    outputBefore = (await readOutput()).length
    await next.patchFile('app/styles.css', '.text {\n  color: blue;\n}\n')
    await next.patchFile('app/page.tsx', broken(page))
    await expect
      .poll(async () => (await readOutput()).slice(outputBefore), { timeout: 3_000 })
      .toContain('Compiled in ')

    await next.patchFile('app/page.tsx', page)
    await expect
      .poll(
        () =>
          heldCssBatches.some((batch) => {
            const deleted = batch.indexOf('deleted')
            return deleted !== -1 && batch.indexOf('added', deleted + 1) !== -1
          }),
        { timeout: 3_000 }
      )
      .toBe(true)
    await expect.poll(color, { timeout: 3_000 }).toBe('rgb(0, 0, 255)')
  })
})
