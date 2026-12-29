// Ported from test/development/app-dir/next-after-app-invalid-usage/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

// `readCliLogs` of the fixture's `basic/utils/log.js`.
const readCliLogs = (output: string) =>
  output
    .split('\n')
    .map((line) => {
      const match = line.match(/^<test-log>(?<value>.+?)<\/test-log>$/)
      return match ? JSON.parse(match.groups!.value) : null
    })
    .filter(Boolean)

test.describe('after() - invalid usages', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/next-after-app-invalid-usage/index.test.ts',
    setup: { files: fileRef('basic') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let currentCliOutputIndex = 0
  test.beforeEach(async () => {
    currentCliOutputIndex = (await next.get<string>('cliOutput')).length
  })

  const getAfterLogs = async () => {
    const cliOutput = await next.get<string>('cliOutput')
    if (cliOutput.length < currentCliOutputIndex) {
      // cliOutput shrank since we started the test, so something (like a `sandbox`) reset the logs
      currentCliOutputIndex = 0
    }
    return readCliLogs(cliOutput.slice(currentCliOutputIndex))
  }

  test('errors at compile time when used in a client module', async ({ browser }) => {
    await openPage(browser, next, '/invalid-in-client')

    await overlay(browser).waitForRedbox()
    expect(await overlay(browser).getRedboxSource()).toMatch(
      /You're importing a module that depends on "?after"? into a React Client Component module\. This API is only available in Server Components but one of its parents is marked with "use client", so this module is also a Client Component\./
    )
    expect(await getAfterLogs()).toHaveLength(0)
  })
})
