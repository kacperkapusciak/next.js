import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { retry } from '../../../e2e/element-reads.util.ts'
import { elementText } from '../../app-dir/element.util.ts'
import { bodyText, cliOutput, createHmrApp, type HmrOptions } from './hmr.util.ts'

export function runBasicHmrTest({ source, nextConfig }: HmrOptions) {
  const next = createHmrApp(
    { source, nextConfig },
    // `next.start()` in the last test then reuses the port, as `next.forcedPort` did.
    { forcedPort: 'random' }
  )
  const { basePath } = nextConfig

  test('should have correct router.isReady for auto-export page', async ({ browser }) => {
    await openPage(browser, next, basePath + '/auto-export-is-ready')

    await retry(async () => {
      expect(await elementText(browser, '#ready')).toBe('yes')
      expect(JSON.parse(await elementText(browser, '#query'))).toEqual({})
    })

    await openPage(browser, next, basePath + '/auto-export-is-ready?hello=world')

    await retry(async () => {
      expect(await elementText(browser, '#ready')).toBe('yes')
      expect(JSON.parse(await elementText(browser, '#query'))).toEqual({
        hello: 'world',
      })
    })
  })

  test('should have correct router.isReady for getStaticProps page', async ({ browser }) => {
    await openPage(browser, next, basePath + '/gsp-is-ready')

    await retry(async () => {
      expect(await elementText(browser, '#ready')).toBe('yes')
      expect(JSON.parse(await elementText(browser, '#query'))).toEqual({})
    })

    await openPage(browser, next, basePath + '/gsp-is-ready?hello=world')

    await retry(async () => {
      expect(await elementText(browser, '#ready')).toBe('yes')
      expect(JSON.parse(await elementText(browser, '#query'))).toEqual({
        hello: 'world',
      })
    })
  })

  test(
    'should have correct compile timing after fixing error',
    { skip: !isTurbopack && 'Turbopack only in the source' },
    async ({ browser }) => {
      await openPage(browser, next, basePath + '/auto-export-is-ready')
      let outputLength = 0
      await next.patchFile(
        'pages/auto-export-is-ready.js',
        (content) => `import hello from 'non-existent'\n` + content,
        async () => {
          await overlay(browser).waitForRedbox()
          await setTimeout(3000)
          outputLength = (await cliOutput(next)).length
        }
      )

      let matches: RegExpMatchArray | null = null
      await retry(async () => {
        const compileTimeStr = (await cliOutput(next)).substring(outputLength)
        matches = compileTimeStr.match(/Compiled.*? in ([\d.]+)\s?(s|ms)/i)
        expect(matches).not.toBeNull()
      }, 10_000)

      const [, compileTime, timeUnit] = matches!

      let compileTimeMs = parseFloat(compileTime)
      if (timeUnit === 's') {
        compileTimeMs = compileTimeMs * 1000
      }
      expect(compileTimeMs).toBeLessThan(3000)
    }
  )

  test('should reload the page when the server restarts', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about')
    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.call('stop')

    let reloadPromise = new Promise((resolve) => {
      livePage().on('request', (req) => {
        if (req.url().endsWith('/hmr/about')) {
          resolve(req.url())
        }
      })
    })

    await next.call('start')

    await reloadPromise
  })
}
