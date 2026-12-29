// Ported from test/e2e/app-dir/next-after-app-static/generate-static-params/index.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { overlay } from '../../../../../support/overlay.ts'

/** `readCliLogs()` from the source's `utils/log.js`. */
const readCliLogs = (output: string): unknown[] =>
  output.split('\n').flatMap((line) => {
    // Deployment build logs can prefix each line with a timestamp.
    const match = line.match(/<test-log>(?<value>.+?)<\/test-log>$/)
    return match ? [JSON.parse(match.groups!.value)] : []
  })

test.describe('after() in generateStaticParams', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/next-after-app-static/generate-static-params/index.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let currentCliOutputIndex = 0
  test.beforeEach(async () => {
    currentCliOutputIndex = (await next.get<string>('cliOutput')).length
  })

  const getLogs = async () => {
    const cliOutput = await next.get<string>('cliOutput')
    if (cliOutput.length < currentCliOutputIndex) {
      // cliOutput shrank since we started the test, so something (like a `sandbox`) reset the logs
      currentCliOutputIndex = 0
    }
    return readCliLogs(cliOutput.slice(currentCliOutputIndex))
  }

  if (isNextDev) {
    test('runs after callbacks when visiting a page in dev', async ({ browser }) => {
      await next.call('start')
      await openPage(browser, next, '/one/a')

      await expect(browser.locator('body')).toHaveText('Param: a')
      await overlay(browser).waitForNoRedbox()
      await expect.poll(getLogs, { timeout: 3_000 }).toContain({
        source: '[generateStaticParams] /one/[myParam]',
      })

      await browser.goto(new URL('/two/d', next.url).href)
      await expect(browser.locator('body')).toHaveText('Param: d')
      await overlay(browser).waitForNoRedbox()
      await expect.poll(getLogs, { timeout: 3_000 }).toContain({
        source: '[generateStaticParams] /two/[myParam]',
      })
    })
  } else {
    test('runs after callbacks for each page during build', async () => {
      await next.call('start')

      // after should run at build time
      const logsFromAfter = await getLogs()
      expect(logsFromAfter).toContain({
        source: '[generateStaticParams] /one/[myParam]',
      })
      expect(logsFromAfter).toContain({
        source: '[generateStaticParams] /two/[myParam]',
      })
    })
  }
})
