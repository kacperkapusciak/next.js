// Ported from test/e2e/app-dir/use-cache-segment-configs/use-cache-segment-configs.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, expectRedbox, overlay } from '../../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('use-cache-segment-configs', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-cache-segment-configs/use-cache-segment-configs.test.ts',
    setup: {
      skipStart: !isNextDev,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The deploy snapshots match Vercel's build-log format, which drops
  // code-frame indentation, and `getBuildOutput()` stops at Vercel's
  // `Error: Command "..." exited with N` line. Other hosts format their build
  // logs differently.
  test(
    "it should error when using segment configs that aren't supported by useCache",
    { skip: forceGate('!deploy || vercel') },
    async ({ browser }) => {
      if (isNextDev) {
        await openPage(browser, next, '/runtime')

        await overlay(browser).waitForRedbox()

        if (isTurbopack) {
          await expectRedbox(
            browser,
            `
         {
           "description": "Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./app/runtime/page.tsx (1:14)
         Error: Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
         > 1 | export const runtime = 'edge'
             |              ^^^^^^^",
           "stack": [],
         }
        `
          )
        } else if (isRspack) {
          await expectRedbox(
            browser,
            `
         {
           "description": "  ╰─▶   × Error:   x Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "<FIXME-nextjs-internal-source>
           ╰─▶   × Error:   x Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
                 │    ,-[1:1]
                 │  1 | export const runtime = 'edge'
                 │    :              ^^^^^^^
                 │  2 |
                 │  3 | export default function Page() {
                 │  4 |   return <div>This page uses \`export const runtime\`.</div>
                 │    \`----
                 │",
           "stack": [],
         }
        `
          )
        } else {
          // FIXME: Fix broken import trace for Webpack loader resource.
          await expectRedbox(
            browser,
            `
         {
           "description": "  x Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "<FIXME-nextjs-internal-source>
         Error:   x Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
            ,-[1:1]
          1 | export const runtime = 'edge'
            :              ^^^^^^^
          2 |
          3 | export default function Page() {
          4 |   return <div>This page uses \`export const runtime\`.</div>
            \`----",
           "stack": [],
         }
        `
          )
        }
      } else {
        expect(
          await next.call('start').then(
            () => 'started',
            () => 'failed'
          )
        ).toBe('failed')
        const cliOutput = await next.get<string>('cliOutput')

        const buildOutput = getBuildOutput(cliOutput, isNextDeploy)

        if (isTurbopack && isNextDeploy) {
          // Vercel removes code-frame indentation and may omit blank log lines.
          await expectInlineSnapshot(
            buildOutput
              .split('\n')
              .filter((line) => line.trim())
              .join('\n'),
            `
         "Error: Turbopack build failed with 1 error:
         ./app/runtime/page.tsx:1:14
         Error: Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
         > 1 | export const runtime = 'edge'
         |              ^^^^^^^
         2 |
         3 | export default function Page() {
         4 |   return <div>This page uses \`export const runtime\`.</div>
         Ecmascript file had an error
         at printBuildErrors (<next-internal>)"
        `
          )
        } else if (isTurbopack) {
          await expectInlineSnapshot(
            buildOutput,
            `
         "Error: Turbopack build failed with 1 error:
         ./app/runtime/page.tsx:1:14
         Error: Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
         > 1 | export const runtime = 'edge'
             |              ^^^^^^^
           2 |
           3 | export default function Page() {
           4 |   return <div>This page uses \`export const runtime\`.</div>

         Ecmascript file had an error


             at printBuildErrors (<next-internal>)"
        `
          )
        } else if (isRspack) {
          await expectInlineSnapshot(
            buildOutput,
            `
         "
         // TODO(veil): Fix broken import trace for Webpack loader resource.
           ╰─▶   × Error:   x Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
                 │    ,-[1:1]
                 │  1 | export const runtime = 'edge'
                 │    :              ^^^^^^^
                 │  2 |
                 │  3 | export default function Page() {
                 │  4 |   return <div>This page uses \`export const runtime\`.</div>
                 │    \`----
                 │
               
         Import trace for requested module:
         // TODO(veil): Fix broken import trace for Webpack loader resource.


         > Build failed because of Rspack errors
         "
        `
          )
        } else if (isNextDeploy) {
          // Vercel strips code-frame indentation and trailing whitespace from
          // the fetched build logs.
          await expectInlineSnapshot(
            buildOutput,
            `
         "
         // TODO(veil): Fix broken import trace for Webpack loader resource.
         Error:   x Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
         ,-[1:1]
         1 | export const runtime = 'edge'
         :              ^^^^^^^
         2 |
         3 | export default function Page() {
         4 |   return <div>This page uses \`export const runtime\`.</div>
         \`----

         Import trace for requested module:
         // TODO(veil): Fix broken import trace for Webpack loader resource.


         > Build failed because of webpack errors"
        `
          )
        } else {
          await expectInlineSnapshot(
            buildOutput,
            `
         "
         // TODO(veil): Fix broken import trace for Webpack loader resource.
         Error:   x Route segment config "runtime" is not compatible with \`nextConfig.experimental.useCache\`. Please remove it.
            ,-[1:1]
          1 | export const runtime = 'edge'
            :              ^^^^^^^
          2 | 
          3 | export default function Page() {
          4 |   return <div>This page uses \`export const runtime\`.</div>
            \`----

         Import trace for requested module:
         // TODO(veil): Fix broken import trace for Webpack loader resource.


         > Build failed because of webpack errors
         "
        `
          )
        }
      }
    }
  )
})

function getBuildOutput(cliOutput: string, isNextDeploy: boolean): string {
  const lines: string[] = []
  let skipLines = true

  for (const line of cliOutput.split('\n')) {
    // Package-manager command failures and inspect metadata are not compiler output.
    if (
      isNextDeploy &&
      /^(?:\[ELIFECYCLE\]\s|Error: (?:\[BUILD_UTILS_SPAWN_\d+\] )?Command .* exited with \d+$)/.test(
        stripAnsi(line).trim()
      )
    ) {
      break
    }
    if (!skipLines) {
      if (line.includes('at turbopackBuild')) {
        break
      }

      if (line.includes('__next_edge_ssr_entry__')) {
        lines.push('// TODO(veil): Fix broken import trace for Webpack loader resource.')
      } else {
        lines.push(
          // Framework frames are intentionally printed unsourcemapped (the
          // build process has no source maps); their install-specific paths
          // are not stable.
          stripAnsi(line).replace(
            /(at (?:async )?[\w$.]+) \([^)]*node_modules\/next\/dist[^)]*\)/,
            '$1 (<next-internal>)'
          )
        )
      }
    } else if (line.includes('Build error occurred') || line.includes('Failed to compile')) {
      skipLines = false
    }
  }

  return lines.join('\n')
}
