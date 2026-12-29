// Ported from test/development/app-dir/turbopack-ignore-issue/turbopack-ignore-issue.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('turbopack-ignore-issue', () => {
  test.describe('with turbopack.ignoreIssue config', () => {
    const next = createNextApp({
      source: 'test/development/app-dir/turbopack-ignore-issue/turbopack-ignore-issue.test.ts',
      setup: {
        // turbopack.ignoreIssue is turbopack-only
        nextConfig: {
          turbopack: {
            ignoreIssue: [
              {
                // glob string pattern for path
                path: '**/with-warning/**',
              },
              {
                path: '**/with-error/**',
              },
              {
                path: '**/server-with-warning/**',
              },
              {
                path: '**/server-with-error/**',
              },
              {
                path: '**/route-with-warning/**',
              },
              {
                path: '**/route-with-error/**',
              },
            ],
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())
    if (!isTurbopack) {
      test('should skip tests since turbopack.ignoreIssue only works with Turbopack', () => {})
      return
    }

    test('should suppress ignored warning from cli output', async () => {
      // Trigger compilation of the warning page
      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/with-warning')

      // Wait for compilation to finish (the GET log line confirms the page
      // was fully compiled and rendered).
      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('GET /with-warning')
      }).toPass({ timeout: 3_000 })

      // Now that compilation is complete, the warning should be absent
      // because our turbopack.ignoreIssue rule matches the path.
      const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(output).not.toContain('a-missing-module-for-testing')
    })

    test('should suppress ignored error from error overlay', async ({ browser }) => {
      // Navigate to the page with a top-level require of a missing module
      // (outside try-catch), which normally produces an error shown in the
      // error overlay.
      await openPage(browser, next, '/with-error')
      await overlay(browser).waitForNoRedbox()
    })

    test('should suppress ignored server component warning from cli output', async () => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/server-with-warning')

      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('GET /server-with-warning')
      }).toPass({ timeout: 3_000 })

      const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(output).not.toContain('a-missing-module-for-server-warning-testing')
    })

    test('should suppress ignored server component error from error overlay', async ({
      browser,
    }) => {
      await openPage(browser, next, '/server-with-error')
      await overlay(browser).waitForNoRedbox()
    })

    test('should suppress ignored route handler warning from cli output', async () => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/route-with-warning')

      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('GET /route-with-warning')
      }).toPass({ timeout: 3_000 })

      const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(output).not.toContain('a-missing-module-for-route-warning-testing')
    })

    test('should suppress ignored route handler error from cli output', async () => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/route-with-error')

      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('GET /route-with-error')
      }).toPass({ timeout: 3_000 })

      const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
      expect(output).not.toContain('a-missing-module-for-route-error-testing')
    })

    test('should still show issues for pages without ignore rules', async () => {
      // The home page should compile normally without issues
      const res = await fetch(next.url + '/')
      expect(res.status).toBe(200)
      const html = await res.text()
      expect(html).toContain('hello world')
    })
  })

  test.describe('without turbopack.ignoreIssue config', () => {
    const next = createNextApp({
      source: 'test/development/app-dir/turbopack-ignore-issue/turbopack-ignore-issue.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should show warning in cli output when not ignored', async () => {
      // Trigger compilation of the warning page
      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/with-warning')

      // The warning about 'a-missing-module-for-testing' should appear
      // since there is no turbopack.ignoreIssue config
      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('a-missing-module-for-testing')
      }).toPass({ timeout: 3_000 })
    })

    test('should show error in error overlay when not ignored', async ({ browser }) => {
      if (!isTurbopack) {
        // turbopack.ignoreIssue only works with Turbopack
        return
      }

      // Navigate to the page with a top-level require of a missing module.
      // Without turbopack.ignoreIssue, the error should appear in the overlay.
      await openPage(browser, next, '/with-error')
      await overlay(browser).waitForRedbox()
    })

    test('should show server component warning in cli output when not ignored', async () => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/server-with-warning')

      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('a-missing-module-for-server-warning-testing')
      }).toPass({ timeout: 3_000 })
    })

    test('should show server component error in error overlay when not ignored', async ({
      browser,
    }) => {
      if (!isTurbopack) {
        return
      }

      await openPage(browser, next, '/server-with-error')
      await overlay(browser).waitForRedbox()
    })

    test('should show route handler warning in cli output when not ignored', async () => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/route-with-warning')

      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('a-missing-module-for-route-warning-testing')
      }).toPass({ timeout: 3_000 })
    })

    test('should show route handler error in cli output when not ignored', async () => {
      if (!isTurbopack) {
        return
      }

      const outputIndex = (await next.get<string>('cliOutput')).length
      await fetch(next.url + '/route-with-error')

      await expect(async () => {
        const output = stripAnsi((await next.get<string>('cliOutput')).slice(outputIndex))
        expect(output).toContain('a-missing-module-for-route-error-testing')
      }).toPass({ timeout: 3_000 })
    })
  })
})
