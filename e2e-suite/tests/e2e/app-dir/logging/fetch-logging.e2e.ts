// Ported from test/e2e/app-dir/logging/fetch-logging.test.ts
import { stripVTControlCharacters as stripAnsi } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const source = 'test/e2e/app-dir/logging/fetch-logging.test.ts'
const randomUrl = 'https://next-data-api-endpoint.vercel.app/api/random'

const cacheReasonRegex = /Cache (missed|skipped) reason: /

interface ParsedLog {
  method: string
  url: string
  statusCode: number
  responseTime: number
  cache: string | undefined
}

function parseLogsFromCli(cliOutput: string) {
  const logs = stripAnsi(cliOutput)
    .split('\n')
    .filter((log) => cacheReasonRegex.test(log) || log.includes('GET'))

  return logs.reduce<ParsedLog[]>((parsedLogs, log) => {
    if (cacheReasonRegex.test(log)) {
      // cache miss/skip reason
      // Example of `log`: "│ │ Cache skipped reason: (cache: no-cache)"
      const reasonSegment = log.split(cacheReasonRegex, 3)[2].trim()
      const reason = reasonSegment.slice(1, -1)
      parsedLogs[parsedLogs.length - 1].cache = reason
    } else {
      // request info
      const trimmedLog = log.replace(/^[^a-zA-Z]+/, '')
      const [method, url, statusCode, responseTime] = trimmedLog.split(' ', 5)

      parsedLogs.push({
        method,
        url,
        statusCode: parseInt(statusCode, 10),
        responseTime: parseInt(responseTime, 10),
        cache: undefined,
      })
    }
    return parsedLogs
  }, [])
}

const countOf = (text: string, part: string) => text.split(part).length - 1

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('app-dir - fetch logging', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const outputLength = async () => (await next.get<string>('cliOutput')).length

  if (isNextDev) {
    test('should not log requests for HMR refreshes', async ({ browser }) => {
      await openPage(browser, next, '/fetch-no-store')

      const headline = browser.locator('h1').first()
      await headline.waitFor({ timeout: 10_000 })
      await expect(headline).toHaveText('Hello World!')
      const outputIndex = await outputLength()

      await next.patchFile(
        'app/fetch-no-store/page.js',
        (content) => content!.replace('Hello World!', 'Hello Test!'),
        async () => {
          await expect(async () => {
            expect(await headline.textContent()).toBe('Hello Test!')
            const logs = stripAnsi(next.cliOutput.slice(outputIndex))
            expect(logs).toContain(' GET /fetch-no-store')
            expect(logs).not.toContain(` │ GET `)
            // TODO: remove custom duration in case we increase the default.
          }).toPass({ timeout: 5_000 })
        }
      )
    })
  }

  // TODO: remove when there is a test for isNextDev === false
  test('placeholder to satisfy at least one test when isNextDev is false', async () => {
    expect(true).toBe(true)
  })
})

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('app-dir - logging', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const outputLength = async () => (await next.get<string>('cliOutput')).length

  // `registerFetchLoggingTests()` with fetch logging and full URLs on.
  test.describe('with fetches verbose logging', () => {
    test('should only log requests in development mode', async () => {
      const outputIndex = await outputLength()
      await fetch(next.url + '/default-cache')

      await expect(async () => {
        const logs = stripAnsi(next.cliOutput.slice(outputIndex))
        if (isNextDev) {
          expect(logs).toContain('GET /default-cache 200')
        } else {
          expect(logs).not.toContain('GET /default-cache 200')
        }
      }).toPass({ timeout: 3_000 })
    })

    if (isNextDev) {
      test("should log 'skip' cache status with a reason when cache: 'no-cache' is used", async () => {
        const outputIndex = await outputLength()
        await fetch(next.url + '/default-cache')

        await expect(async () => {
          const logs = parseLogsFromCli(next.cliOutput.slice(outputIndex))

          const logEntry = logs.find((log) => log.url.includes('api/random?no-cache'))

          expect(logs.some((log) => log.url.includes('..'))).toBe(false)

          expect(logEntry?.cache).toBe('cache: no-cache')
        }).toPass({ timeout: 3_000 })
      })

      test("should log 'skip' cache status with a reason when revalidate: 0 is used", async () => {
        const outputIndex = await outputLength()
        await fetch(next.url + '/default-cache')
        await expect(async () => {
          const logs = parseLogsFromCli(next.cliOutput.slice(outputIndex))

          const logEntry = logs.find((log) => log.url.includes('api/random?revalidate-0'))

          expect(logEntry?.cache).toBe('revalidate: 0')
        }).toPass({ timeout: 3_000 })
      })

      test("should log 'skip' cache status with a reason when the browser indicates caching should be ignored", async () => {
        const outputIndex = await outputLength()
        await fetch(next.url + '/default-cache', {
          headers: { 'Cache-Control': 'no-cache' },
        })
        await expect(async () => {
          const logs = parseLogsFromCli(next.cliOutput.slice(outputIndex))

          const logEntry = logs.find((log) => log.url.includes('api/random?auto-cache'))

          expect(logEntry?.cache).toBe('cache-control: no-cache (hard refresh)')
        }).toPass({ timeout: 3_000 })
      })

      test('should log requests with correct indentation', async () => {
        const outputIndex = await outputLength()
        await fetch(next.url + '/default-cache')

        await expect(async () => {
          const logs = stripAnsi(next.cliOutput.slice(outputIndex))
          expect(countOf(logs, ' GET /default-cache')).toBe(1)
          expect(countOf(logs, ` │ GET ${randomUrl}`)).toBe(7)
          expect(countOf(logs, ' │ │ Cache skipped reason')).toBe(3)
        }).toPass({ timeout: 3_000 })
      })

      test('should not limit the number of requests that are logged', async () => {
        const outputIndex = await outputLength()
        await fetch(next.url + '/many-requests')

        await expect(async () => {
          const logs = stripAnsi(next.cliOutput.slice(outputIndex))
          expect(countOf(logs, ` │ GET ${randomUrl}`)).toBe(6)
          expect(countOf(logs, ` │ POST ${randomUrl}`)).toBe(6)
        }).toPass({ timeout: 3_000 })
      })

      test('should show cache reason of noStore when use with fetch', async () => {
        const logLength = await outputLength()
        await fetch(next.url + '/no-store')

        await expect(async () => {
          const output = stripAnsi(next.cliOutput.slice(logLength))
          expect(output).toContain('Cache skipped reason: (noStore call)')
        }).toPass({ timeout: 3_000 })
      })

      test('should respect request.init.cache when use with fetch input is instance', async () => {
        const logLength = await outputLength()
        await fetch(next.url + '/fetch-no-store')

        await expect(async () => {
          const output = stripAnsi(next.cliOutput.slice(logLength))
          expect(output).toContain('Cache skipped reason: (cache: no-store)')
        }).toPass({ timeout: 3_000 })
      })

      test('should log each page request only once', async () => {
        const outputIndex = await outputLength()
        await fetch(next.url + '/')
        await expect(async () => {
          const logsAfterRequest = stripAnsi(next.cliOutput.slice(outputIndex))
          // Only show `GET /` once
          expect(logsAfterRequest.split('GET /').length).toBe(2)
        }).toPass({ timeout: 3_000 })
      })

      test('should exclude Middleware invoked and _rsc requests', async ({ browser }) => {
        const outputIndex = await outputLength()

        await openPage(browser, next, '/link')
        await browser.locator('a#foo').click()
        await browser.locator('h2').first().waitFor({ timeout: 10_000 })
        const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(logs).not.toContain('/_next/static')
        expect(logs).not.toContain('?_rsc')
      })

      test('should not log _rsc query for client navigation RSC request', async ({ browser }) => {
        const outputIndex = await outputLength()

        await openPage(browser, next, '/')
        await browser.locator('a#nav-headers').click()
        await browser.locator('p').first().waitFor({ timeout: 10_000 })
        const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))

        expect(logs).toContain('GET /')
        expect(logs).toContain('GET /headers')
        expect(logs).not.toContain('/_next/static')
        expect(logs).not.toContain('?_rsc')
      })

      test('should log requests for client-side navigations', async ({ browser }) => {
        const outputIndex = await outputLength()
        await openPage(browser, next, '/')
        await browser.locator('#nav-default-cache').click()
        await browser.locator('h1').first().waitFor({ timeout: 10_000 })

        await expect(async () => {
          const logs = stripAnsi(next.cliOutput.slice(outputIndex))
          expect(countOf(logs, ` │ GET ${randomUrl}`)).toBe(7)
        }).toPass({ timeout: 3_000 })
      })

      test('should log requests for after revalidation via server action', async ({ browser }) => {
        let outputIndex = await outputLength()
        await openPage(browser, next, '/default-cache')

        await expect(async () => {
          const logs = stripAnsi(next.cliOutput.slice(outputIndex))
          expect(countOf(logs, ` │ GET ${randomUrl}`)).toBe(7)
        }).toPass({ timeout: 3_000 })

        outputIndex = await outputLength()

        await browser.locator('#revalidate-button').click()

        await expect(async () => {
          const logs = stripAnsi(next.cliOutput.slice(outputIndex))
          expect(countOf(logs, ` │ GET ${randomUrl}`)).toBe(7)
        }).toPass({ timeout: 3_000 })
      })

      test.describe('when logging.fetches.hmrRefreshes is true', () => {
        test.beforeAll(async () => {
          await next.patchFile('next.config.js', (content) =>
            content!.replace('// hmrRefreshes: true', 'hmrRefreshes: true')
          )
        })

        test.afterAll(async () => {
          await next.patchFile('next.config.js', (content) =>
            content!.replace('hmrRefreshes: true', '// hmrRefreshes: true')
          )
        })

        test('should log requests for HMR refreshes', async ({ browser }) => {
          await openPage(browser, next, '/fetch-no-store')
          const headline = browser.locator('h1').first()
          await headline.waitFor({ timeout: 10_000 })
          await expect(headline).toHaveText('Hello World!')
          const outputIndex = await outputLength()

          await next.patchFile(
            'app/fetch-no-store/page.js',
            (content) => content!.replace('Hello World!', 'Hello Test!'),
            async () => {
              await expect(async () => {
                expect(await headline.textContent()).toBe('Hello Test!')

                const logs = stripAnsi(next.cliOutput.slice(outputIndex)).replace(/\d+ms/g, '1ms')

                expect(logs).toContain(' GET /fetch-no-store')
                expect(logs).toContain(` │ GET ${randomUrl}?request-input 200 in 1ms (HMR cache)`)
                // TODO: remove custom duration in case we increase the default.
              }).toPass({ timeout: 5_000 })
            }
          )
        })
      })
    }
    if (isNextDev) {
      test('should not contain trailing word page for app router routes', async () => {
        const logLength = await outputLength()
        await fetch(next.url + '/')

        await expect(async () => {
          const output = stripAnsi(next.cliOutput.slice(logLength))
          expect(output).toContain('/')
          expect(output).not.toContain('/page')
        }).toPass({ timeout: 3_000 })
      })

      test('should not contain metadata internal segments for dynamic metadata routes', async () => {
        const logLength = await outputLength()
        await fetch(next.url + '/dynamic/big/icon')

        await expect(async () => {
          const output = stripAnsi(next.cliOutput.slice(logLength))
          expect(output).toContain('/dynamic/big/icon')
          expect(output).not.toContain('/(group)')
          expect(output).not.toContain('[__metadata_id__]')
          expect(output).not.toContain('/route')
        }).toPass({ timeout: 3_000 })
      })
    }
  })
})
