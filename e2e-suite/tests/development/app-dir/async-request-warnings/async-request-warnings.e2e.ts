// Ported from test/development/app-dir/async-request-warnings/async-request-warnings.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('dynamic-requests warnings', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/async-request-warnings/async-request-warnings.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('warnings on sync cookie access', async ({ browser }) => {
    const nextDevBootstrapOutputIndex = (await next.get<string>('cliOutput')).length

    await openPage(browser, next, '/request/cookies', { recordLogs: true })

    const browserConsoleWarnings = (await browserLogs(browser))
      .filter((log) => log.source === 'warning')
      .map((log) => log.message)
    const terminalOutput = (await next.get<string>('cliOutput')).slice(nextDevBootstrapOutputIndex)
    const terminalCookieErrors = terminalOutput.split('\n').filter((line) => {
      return line.includes('Route "/request/cookies')
    })
    expect({ browserConsoleWarnings, terminalCookieErrors }).toEqual({
      browserConsoleWarnings: [expect.stringContaining('`cookies().get`.')],
      terminalCookieErrors: [expect.stringContaining('`cookies().get`.')],
    })
  })

  test('warnings on sync draftMode access', async ({ browser }) => {
    const nextDevBootstrapOutputIndex = (await next.get<string>('cliOutput')).length

    await openPage(browser, next, '/request/draftMode', { recordLogs: true })

    const browserConsoleWarnings = (await browserLogs(browser))
      .filter((log) => log.source === 'warning')
      .map((log) => log.message)
    const terminalOutput = (await next.get<string>('cliOutput')).slice(nextDevBootstrapOutputIndex)
    const terminalCookieErrors = terminalOutput.split('\n').filter((line) => {
      return line.includes('Route "/request/draftMode')
    })
    expect({ browserConsoleWarnings, terminalCookieErrors }).toEqual({
      browserConsoleWarnings: [expect.stringContaining('`draftMode().isEnabled`.')],
      terminalCookieErrors: [expect.stringContaining('`draftMode().isEnabled`.')],
    })
  })

  test('warnings on sync headers access', async ({ browser }) => {
    const nextDevBootstrapOutputIndex = (await next.get<string>('cliOutput')).length

    await openPage(browser, next, '/request/headers', { recordLogs: true })

    const browserConsoleWarnings = (await browserLogs(browser))
      .filter((log) => log.source === 'warning')
      .map((log) => log.message)
    const terminalOutput = (await next.get<string>('cliOutput')).slice(nextDevBootstrapOutputIndex)
    const terminalCookieErrors = terminalOutput.split('\n').filter((line) => {
      return line.includes('Route "/request/headers')
    })
    expect({ browserConsoleWarnings, terminalCookieErrors }).toEqual({
      browserConsoleWarnings: [expect.stringContaining('`headers().get`.')],
      terminalCookieErrors: [expect.stringContaining('`headers().get`.')],
    })
  })

  test('warnings on sync params access', async ({ browser }) => {
    const nextDevBootstrapOutputIndex = (await next.get<string>('cliOutput')).length

    await openPage(browser, next, '/request/params/[slug]', { recordLogs: true })

    const browserConsoleWarnings = (await browserLogs(browser))
      .filter((log) => log.source === 'warning')
      .map((log) => log.message)
    const terminalOutput = (await next.get<string>('cliOutput')).slice(nextDevBootstrapOutputIndex)
    const terminalCookieErrors = terminalOutput.split('\n').filter((line) => {
      return line.includes('Route "/request/params/[slug]')
    })
    expect({ browserConsoleWarnings, terminalCookieErrors }).toEqual({
      browserConsoleWarnings: [expect.stringContaining('`params.slug`.')],
      terminalCookieErrors: [expect.stringContaining('`params.slug`.')],
    })
  })

  test('warnings on sync searchParams access', async ({ browser }) => {
    const nextDevBootstrapOutputIndex = (await next.get<string>('cliOutput')).length

    await openPage(browser, next, '/request/searchParams', { recordLogs: true })

    const browserConsoleWarnings = (await browserLogs(browser))
      .filter((log) => log.source === 'warning')
      .map((log) => log.message)
    const terminalOutput = (await next.get<string>('cliOutput')).slice(nextDevBootstrapOutputIndex)
    const terminalCookieErrors = terminalOutput.split('\n').filter((line) => {
      return line.includes('Route "/request/searchParams')
    })
    expect({ browserConsoleWarnings, terminalCookieErrors }).toEqual({
      browserConsoleWarnings: [expect.stringContaining('`searchParams.slug`.')],
      terminalCookieErrors: [expect.stringContaining('`searchParams.slug`.')],
    })
  })

  test.describe('no warnings', () => {
    test('should have no warnings on normal rsc page without accessing params', async ({
      browser,
    }) => {
      await openPage(browser, next, '/no-access/normal', { recordLogs: true })
      const browserConsoleWarnings = (await browserLogs(browser))
        .filter((log) => log.source === 'warning')
        .map((log) => log.message)

      expect(browserConsoleWarnings.length).toBe(0)
    })

    test('should only have hydration warnings on hydration mismatch page without accessing params', async ({
      browser,
    }) => {
      await openPage(browser, next, '/no-access/mismatch', { recordLogs: true })
      const browserLogItems = await browserLogs(browser)
      console.log('browserLogItems', browserLogItems)
      const browserConsoleWarnings = browserLogItems
        .filter((log) => log.source === 'warning')
        .map((log) => log.message)

      // We assert there are zero logged errors but first we assert specific strings b/c we want a better
      // failure message if these do appear
      expect(browserConsoleWarnings).not.toEqual(
        expect.arrayContaining([
          expect.stringContaining('param property was accessed directly with'),
          expect.stringContaining('searchParam property was accessed directly with'),
        ])
      )

      // Even though there is a hydration error it does show up in the logs list b/c it is an
      // uncaught Error not a console.error. We expect there to be no logged errors
      expect(browserConsoleWarnings.length).toBe(0)
    })
  })
})
