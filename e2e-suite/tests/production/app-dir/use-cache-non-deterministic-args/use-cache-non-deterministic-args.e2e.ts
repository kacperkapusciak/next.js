// Ported from test/production/app-dir/use-cache-non-deterministic-args/use-cache-non-deterministic-args.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('use-cache-non-deterministic-args', () => {
  const next = createNextApp({
    source:
      'test/production/app-dir/use-cache-non-deterministic-args/use-cache-non-deterministic-args.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const cliOutput = () => next.get<string>('cliOutput')

  test('should warn about non-deterministic cache args during on-demand prerender', async ({
    browser,
  }) => {
    const outputIndex = (await cliOutput()).length
    await openPage(browser, next, '/unknown')

    const output = (await cliOutput()).slice(outputIndex)
    expect(output).not.toContain('Connection closed')
    expect(output).toContain('Unexpected cache miss after cache warming phase during prerendering')
  })

  test('should warn about non-deterministic cache args during runtime prefetch', async ({
    browser,
  }) => {
    const outputIndex = (await cliOutput()).length

    let onRuntimePrefetchDone: () => void
    const runtimePrefetchDone = new Promise<void>((resolve) => {
      onRuntimePrefetchDone = resolve
    })

    // Visit /with-runtime-prefetch to render the Link. The link being visible
    // in the viewport triggers a runtime prefetch for the /known route.
    await openPage(browser, next, '/with-runtime-prefetch', {
      beforePageLoad(page) {
        page.on('response', (res) => {
          const url = new URL(res.url())
          const request = res.request()
          if (url.pathname === '/known' && request.headers()['next-router-prefetch'] === '2') {
            onRuntimePrefetchDone()
          }
        })
      },
    })

    await runtimePrefetchDone

    const output = (await cliOutput()).slice(outputIndex)
    expect(output).not.toContain('Connection closed')
    expect(output).toContain('Unexpected cache miss after cache warming phase during prerendering')
  })
})
