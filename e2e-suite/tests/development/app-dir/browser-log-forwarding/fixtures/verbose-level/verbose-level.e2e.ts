// Ported from test/development/app-dir/browser-log-forwarding/fixtures/verbose-level/verbose-level.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../../support/next-app.ts'
import { openPage } from '../../../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../../../support/overlay.ts'

function browserLogs(output: string) {
  return output
    .split('\n')
    .filter(
      (line) =>
        line.includes('[browser]') &&
        !line.includes('Next.js hydrate callback fire') &&
        !line.includes('connected to ws at') &&
        !line.includes('received ws message') &&
        !line.includes('Download the React DevTools') &&
        !line.includes('Next.js page already hydrated')
    )
}

test.describe('browser-log-forwarding verbose level', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/browser-log-forwarding/fixtures/verbose-level/verbose-level.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should forward all logs to terminal', async ({ browser }) => {
    // stdout and stderr are independent pipes. Check order within each one,
    // not the order in which their chunks reach the test process.
    let stdout = ''
    let stderr = ''
    function onStdout(chunk: unknown) {
      stdout += chunk
    }
    function onStderr(chunk: unknown) {
      stderr += chunk
    }
    await next.call('on', 'stdout', onStdout)
    await next.call('on', 'stderr', onStderr)
    try {
      await openPage(browser, next, '/')
      await expect(() => {
        expect(stdout).toContain('[browser] browser log:')
        expect(stdout).toContain('[browser] browser info:')
        expect(stdout).toContain('[browser] browser debug:')
        expect(stderr).toContain('[browser] browser warn:')
        expect(stderr).toContain('[browser] browser error:')
      }).toPass({ timeout: 3000 })
    } finally {
      await next.call('off', 'stdout', onStdout)
      await next.call('off', 'stderr', onStderr)
    }

    await expectInlineSnapshot(
      browserLogs(stdout),
      `
      [
        "[browser] browser log: this is a log message (app/page.tsx:7:13)",
        "[browser] browser info: this is an info message (app/page.tsx:8:13)",
        "[browser] browser debug: this is a debug message (app/page.tsx:11:13)",
      ]
    `
    )
    await expectInlineSnapshot(
      browserLogs(stderr),
      `
      [
        "[browser] browser warn: this is a warning message (app/page.tsx:9:13)",
        "[browser] browser error: this is an error message ",
      ]
    `
    )
  })
})
