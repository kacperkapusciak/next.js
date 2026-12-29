// Ported from test/e2e/app-dir/cache-components-errors/console-patch.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, loadRepoHelper } from '../../../../support/overlay.ts'

const { getPrerenderOutput } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/cache-components-errors/utils.ts')
>('test/e2e/app-dir/cache-components-errors/utils.ts')

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('Cache Components Errors', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/cache-components-errors/console-patch.test.ts',
    setup: {
      files: fileRef('fixtures/console-patch'),
      skipStart: !isNextDev,
      // In deploy mode, `env` also reaches the deploy tooling and the deployed
      // functions, where `./patch-console.js` can't be resolved, so only the
      // build gets the patched console there.
      ...(isNextDeploy
        ? {
            buildCommand: "NODE_OPTIONS='--require ./patch-console.js' next build",
          }
        : {
            env: {
              NODE_OPTIONS: '--require ./patch-console.js',
            },
          }),
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let cliOutputLength: number

  test.beforeEach(async () => {
    cliOutputLength = (await next.get<string>('cliOutput')).length
  })

  test.afterEach(async () => {
    if (!isNextDev && !isNextDeploy) {
      await next.call('stop')
    }
  })

  test.describe('Sync IO in console methods', () => {
    test.describe('Console Patching', () => {
      if (isNextDev) {
        test('does not warn about sync IO if console.log is patched to call new Date() internally', async ({
          browser,
        }) => {
          await fetch(next.url + '/404')

          // Wait for after 404 is rendered to the console.
          await expect
            .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
            .toContain('GET /404 404')

          const from = (await next.get<string>('cliOutput')).length

          await openPage(browser, next, '/')

          // trim off any logs after the HTTP request finished
          const output = (await next.get<string>('cliOutput')).slice(from)
          expect(output).toContain('GET / 200')
          const snapshot = output.slice(0, output.indexOf('GET / 200')).trim()

          await expectInlineSnapshot(
            snapshot,
            `"[<timestamp>] This is a console log from a server component page"`
          )
        })
      } else {
        test('does not fail the build for Sync IO if console.log is patched to call new Date() internally', async () => {
          if (isNextDeploy) {
            // The deployment only succeeds if the build does.
            await next.call('start')

            expect(await next.get<string>('cliOutput')).toContain(
              '[<timestamp>] This is a console log from a server component page'
            )
            expect(await next.get<string>('cliOutput')).not.toContain('Build error occurred')
            return
          }

          try {
            await next.call('build')
          } catch {}

          const output = getPrerenderOutput(
            (await next.get<string>('cliOutput')).slice(cliOutputLength),
            { isMinified: true }
          )

          if (isTurbopack) {
            await expectInlineSnapshot(
              output,
              `
             "[<timestamp>] This is a console log from a server component page
             [<timestamp>] This is a console log from a server component page
             [<timestamp>]"
            `
            )
          } else {
            await expectInlineSnapshot(
              output,
              `
             "[<timestamp>] This is a console log from a server component page
             [<timestamp>] This is a console log from a server component page
             [<timestamp>]   Collecting build traces ...
             [<timestamp>]"
            `
            )
          }
        })
      }
    })
  })
})
