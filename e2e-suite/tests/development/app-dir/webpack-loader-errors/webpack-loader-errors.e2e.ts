// Ported from test/development/app-dir/webpack-loader-errors/webpack-loader-errors.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

test.describe('webpack-loader-errors', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/webpack-loader-errors/webpack-loader-errors.test.ts',
    setup: { skipStart: true },
  })
  test.beforeAll(() => next.start())
  test.beforeAll(() => next.call('start'))
  test.afterAll(() => next.stop())

  test.describe('CLI output', () => {
    // Test string-error before error to ensure each error appears independently
    // in the CLI output (webpack only shows errors[0] per compilation)
    test('should show the loader path and error message when a loader throws a plain string', async () => {
      await fetch(next.url + '/string-error')
      await expect(async () => {
        const output = stripAnsi(await next.get<string>('cliOutput'))
        expect(output).toContain('string-error.data')
        expect(output).toContain('A string error thrown by string-error-loader')
        expect(output).toMatch(/\(from .+loaders\/string-error-loader/)
        // webpack compilation output appears asynchronously
      }).toPass({ timeout: 30_000 })
    })

    test('should show the loader path and error message when a loader throws an Error', async () => {
      await fetch(next.url + '/error')
      await expect(async () => {
        const output = stripAnsi(await next.get<string>('cliOutput'))
        expect(output).toContain('error.data')
        expect(output).toContain('An error thrown by error-loader')
        expect(output).toMatch(/\(from .+loaders\/error-loader/)
      }).toPass({ timeout: 30_000 })
    })

    // The following CLI tests are Turbopack-only because webpack's CLI output
    // only logs errors[0] per compilation (see store.ts). When multiple pages
    // have errors, only the first error (by module order) is shown. These
    // error types still work correctly and are tested via the overlay tests.
    if (isTurbopack) {
      test('should surface an unhandled rejected Promise from a loader', async () => {
        await fetch(next.url + '/promise-error')
        await expect(async () => {
          const output = stripAnsi(await next.get<string>('cliOutput'))
          expect(output).toContain('An error thrown by promise-error-loader')
        }).toPass({ timeout: 3_000 })
      })

      test('should surface a setTimeout error thrown after loader completion', async () => {
        await fetch(next.url + '/timeout-error')
        await expect(async () => {
          const output = stripAnsi(await next.get<string>('cliOutput'))
          expect(output).toContain('An error thrown by timeout-error-loader')
        }).toPass({ timeout: 3_000 })
      })

      test('should show the loader path and error message when a loader throws an Error without stack', async () => {
        await fetch(next.url + '/no-stack-error')
        await expect(async () => {
          const output = stripAnsi(await next.get<string>('cliOutput'))
          expect(output).toContain('An error without stack from no-stack-error-loader')
          expect(output).toMatch(/\(from .+loaders\/no-stack-error-loader/)
        }).toPass({ timeout: 3_000 })
      })

      test('should show the loader path and error message when a loader throws a filesystem error', async () => {
        await fetch(next.url + '/fs-error')
        await expect(async () => {
          const output = stripAnsi(await next.get<string>('cliOutput'))
          expect(output).toContain('ENOENT')
          expect(output).toMatch(/\(from .+loaders\/fs-error-loader/)
        }).toPass({ timeout: 3_000 })
      })

      // Turbopack-only: webpack runs loaders in-process, so a loader calling
      // process.exit() would kill the dev server itself. In Turbopack the
      // loader runs in a Node.js subprocess from a worker pool; a hard
      // process exit closes the IPC socket mid-message. This used to surface
      // as an opaque "failed to receive message / unexpected end of file"
      // cascade with no diagnostic context.
      test('should surface a useful error when a loader crashes the Node.js subprocess', async () => {
        await fetch(next.url + '/crash')
        await expect(async () => {
          const output = stripAnsi(await next.get<string>('cliOutput'))
          // The crashing loader wrote to stderr before exiting. With the
          // fix, that output is captured and attached to the error.
          expect(output).toContain('TURBOPACK_CRASH_LOADER_STDERR_MARKER')
          // The crash should not surface as the raw internal cascade.
          expect(output).not.toContain('<WebpackLoadersProcessedAsset as Asset>::content failed')
          // The synthesized error should reference both the crashing
          // resource and the loader that was running, so the user knows
          // exactly which loader to look at.
          expect(output).toContain('crash.data')
          expect(output).toMatch(/loaders \[[^\]]*loaders\/crash-loader/)
        }).toPass({ timeout: 30_000 })
      })
    }
  })

  // Build errors accumulate globally and the overlay shows the first build
  // error (no pagination for build errors). After the CLI tests compile all
  // error routes, the overlay may show any accumulated error. So we only
  // verify that a loader error with "(from ...)" is displayed, not which
  // specific one. The CLI tests above validate each error type specifically.
  test.describe('error overlay', () => {
    test('should show error overlay with loader path when a loader throws a plain string', async ({
      browser,
    }) => {
      await openPage(browser, next, '/string-error')
      await overlay(browser).waitForRedbox()

      const source = await overlay(browser).getRedboxSource()
      expect(source).toMatch(/\(from .+loaders\//)
    })

    test('should show error overlay with loader path when a loader throws an Error', async ({
      browser,
    }) => {
      await openPage(browser, next, '/error')
      await overlay(browser).waitForRedbox()

      const source = await overlay(browser).getRedboxSource()
      expect(source).toMatch(/\(from .+loaders\//)
    })

    test('should show error overlay with loader path when a loader throws an Error without stack', async ({
      browser,
    }) => {
      await openPage(browser, next, '/no-stack-error')
      await overlay(browser).waitForRedbox()

      const source = await overlay(browser).getRedboxSource()
      expect(source).toMatch(/\(from .+loaders\//)
    })

    test('should show error overlay with loader path when a loader throws a filesystem error', async ({
      browser,
    }) => {
      await openPage(browser, next, '/fs-error')
      await overlay(browser).waitForRedbox()

      const source = await overlay(browser).getRedboxSource()
      expect(source).toMatch(/\(from .+loaders\//)
    })
  })
})
