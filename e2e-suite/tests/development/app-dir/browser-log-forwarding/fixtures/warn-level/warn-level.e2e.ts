// Ported from test/development/app-dir/browser-log-forwarding/fixtures/warn-level/warn-level.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../../support/next-app.ts'
import { openPage } from '../../../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../../../support/overlay.ts'

test.describe('browser-log-forwarding warn level', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/browser-log-forwarding/fixtures/warn-level/warn-level.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should forward warn and error logs to terminal', async ({ browser }) => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    await openPage(browser, next, '/')

    await expect(() => {
      const output = next.cliOutput.slice(outputIndex)
      expect(output).toContain('browser error:')
      expect(output).toContain('browser warn:')
    }).toPass({ timeout: 3000 })

    // Get final output after logs are forwarded
    const output = (await next.get<string>('cliOutput')).slice(outputIndex)

    // Filter to only browser forwarded logs, excluding hydration noise
    const browserLogs = output
      .split('\n')
      .filter(
        (line) => line.includes('[browser]') && !line.includes('Next.js hydrate callback fire')
      )
      .join('\n')

    await expectInlineSnapshot(
      browserLogs,
      `
     "[browser] browser warn: this is a warning message (app/page.tsx:9:13)
     [browser] browser error: this is an error message "
    `
    )
  })
})
