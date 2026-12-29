// Ported from test/e2e/app-dir/server-action-logging/server-action-logging.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

const source = 'test/e2e/app-dir/server-action-logging/server-action-logging.test.ts'

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe('server-action-logging', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({ source })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (!isNextDev) {
    test('should not log server actions in production mode', async ({ browser }) => {
      await openPage(browser, next, '/')
      const outputIndex = (await next.get<string>('cliOutput')).length

      await (await element(browser, '#success-action')).click()
      await element(browser, '#result', 10_000)

      // Wait a bit and verify no action logs appear
      await expect(async () => {
        const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        // Should not contain the server action log format
        expect(logs).not.toContain('└─ ƒ successAction')
      }).toPass({ timeout: 3_000 })
    })
    return
  }

  test('should log successful server action', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#success-action')).click()
    await element(browser, '#result', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ successAction')
      expect(logs).toMatch(/└─ ƒ successAction\(5\) in \d+ms/)

      // Validate order: POST request and server action log should be on consecutive lines
      const lines = logs.split('\n')
      const postLineIndex = lines.findIndex((line) => line.includes('POST /'))
      const actionLineIndex = lines.findIndex((line) => line.includes('└─ ƒ successAction'))
      expect(postLineIndex).toBeGreaterThan(-1)
      expect(actionLineIndex).toBe(postLineIndex + 1)
    }).toPass({ timeout: 3_000 })
  })

  test('should log server action with multiple arguments', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#multi-arg-action')).click()
    await element(browser, '#result', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ multiArgAction')
      expect(logs).toMatch(/└─ ƒ multiArgAction\(1, 2, 3\) in \d+ms/)
    }).toPass({ timeout: 3_000 })
  })

  test('should log server action with object argument', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#object-arg-action')).click()
    await element(browser, '#result', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ objectArgAction')
      // safe-stable-stringify outputs JSON format
      expect(logs).toMatch(/└─ ƒ objectArgAction\(\{"name":"test","value":42\}\) in \d+ms/)
    }).toPass({ timeout: 3_000 })
  })

  test('should log server action with array argument (truncated)', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#array-arg-action')).click()
    await element(browser, '#result', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ arrayArgAction')
      // Arrays are truncated by safe-stable-stringify
      expect(logs).toMatch(/└─ ƒ arrayArgAction\(\[1,2,3,.*\]\) in \d+ms/)
    }).toPass({ timeout: 3_000 })
  })

  test('should log redirect action', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#redirect-action')).click()
    await element(browser, '#redirect-target', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ redirectAction')
      expect(logs).toMatch(/└─ ƒ redirectAction\("\/redirect-target"\) in \d+ms/)
    }).toPass({ timeout: 3_000 })
  })

  test('should log notFound action', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#not-found-action')).click()

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ notFoundAction')
      expect(logs).toMatch(/└─ ƒ notFoundAction\(\) in \d+ms/)
    }).toPass({ timeout: 3_000 })
  })

  test('should log error action', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#error-action')).click()
    await element(browser, '#error', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ errorAction')
      expect(logs).toMatch(/└─ ƒ errorAction\(\) in \d+ms/)
    }).toPass({ timeout: 3_000 })
  })

  test('should log server action with promise argument', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#promise-arg-action')).click()
    await element(browser, '#result', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(logs).toContain('└─ ƒ promiseArgAction')
      expect(logs).toMatch(/└─ ƒ promiseArgAction\(.*\) in \d+ms/)
    }).toPass({ timeout: 3_000 })
  })

  test('should log inline action', async ({ browser }) => {
    await openPage(browser, next, '/inline')
    await element(browser, '#inline-page', 10_000)
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#true-inline-action')).click()
    await element(browser, '#result', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      // Inline actions show as <inline action> with file location
      expect(logs).toMatch(/└─ ƒ <inline action>\(10\) in \d+ms app\/inline\/page\.js/)
    }).toPass({ timeout: 3_000 })
  })

  test('should show relative file path in log', async ({ browser }) => {
    await openPage(browser, next, '/')
    const outputIndex = (await next.get<string>('cliOutput')).length

    await (await element(browser, '#success-action')).click()
    await element(browser, '#result', 10_000)

    await expect(async () => {
      const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      // Should show relative path like app/actions.js, not full path
      expect(logs).toMatch(/app\/actions\.js/)
      // Should not contain the test directory prefix
      expect(logs).not.toContain('test/e2e/app-dir/server-action-logging/')
    }).toPass({ timeout: 3_000 })
  })
})

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely asserts local CLI or runtime output that deploy tests do not expose.
test.describe(
  'server-action-logging when logging.serverFunctions is disabled',
  { skip: forceGate('!deploy') },
  () => {
    const next = createNextApp({
      source,
      setup: { env: { NEXT_TEST_SERVER_FUNCTION_LOGGING: 'false' } },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should not log server actions', async ({ browser }) => {
      await openPage(browser, next, '/')
      const outputIndex = (await next.get<string>('cliOutput')).length

      await (await element(browser, '#success-action')).click()
      await element(browser, '#result', 10_000)

      await expect(async () => {
        const logs = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        if (isNextDev) {
          expect(logs).toContain('POST /')
        }
        expect(logs).not.toContain('└─ ƒ successAction')
      }).toPass({ timeout: 3_000 })
    })
  }
)
