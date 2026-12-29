import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../../support/overlay.ts'

type Actions = Record<
  string,
  { exportedName?: string; filename: string; workers: Record<string, unknown> }
>

// Ported from test/production/app-dir/actions-tree-shaking/reexport/reexport.test.ts

interface Options {
  source: string
  /** `process.env.TEST_EDGE` of the source. */
  isEdge: boolean
}

export function registerReexportTests({ source, isEdge }: Options) {
  // TODO: revisit when we have a better side-effect free transform approach for server action
  test.describe(
    'actions-tree-shaking - reexport',
    { skip: !isTurbopack && 'Turbopack only' },
    () => {
      const next = createNextApp({
        source,
        hostEnv: isEdge ? { TEST_EDGE: '1' } : undefined,
        setup: { skipStart: isEdge },
      })
      test.beforeAll(async () => {
        await next.start()
        if (isEdge) {
          const layoutContent = await next.call<string>('readFile', 'app/layout.js')
          await next.patchFile('app/layout.js', layoutContent + `\nexport const runtime = 'edge'`)
          await next.call('start')
        }
      })
      test.afterAll(() => next.stop())

      /** `getActionsRoutesStateByRuntime()` of `../_testing/utils.ts`. */
      async function getActionsRoutesStateByRuntime() {
        const manifest = await next.call<Record<'node' | 'edge', Actions>>(
          'readJSON',
          '.next/server/server-reference-manifest.json'
        )
        const state: Record<string, string[]> = {}
        for (const action of Object.values(manifest[isEdge ? 'edge' : 'node'])) {
          for (const routePath in action.workers) {
            // Normalize when NEXT_SKIP_ISOLATE=1
            const filename = action.filename.startsWith('test/tmp/next-test-')
              ? action.filename.slice(
                  action.filename.indexOf('/', 'test/tmp/next-test-'.length) + 1
                )
              : action.filename
            state[routePath] ??= []
            state[routePath].push(`${filename}#${action.exportedName}`)
          }
        }
        for (const page of Object.values(state)) page.sort()
        return state
      }

      const cliOutput = () => next.get<string>('cliOutput')

      test('should not tree-shake namespace exports the manifest', async () => {
        const actionsRoutesState = await getActionsRoutesStateByRuntime()

        await expectInlineSnapshot(
          actionsRoutesState,
          `
       {
         "app/named-reexport/client/page": [
           "app/named-reexport/client/actions.js#sharedClientLayerAction",
         ],
         "app/named-reexport/server/page": [
           "app/named-reexport/server/actions.js#sharedServerLayerAction",
           "app/named-reexport/server/actions.js#unusedServerLayerAction1",
           "app/named-reexport/server/actions.js#unusedServerLayerAction2",
         ],
         "app/namespace-reexport-2/client/page": [
           "app/namespace-reexport-2/actions/action-modules.js#action",
           "app/namespace-reexport-2/nested.js#getFoo",
         ],
         "app/namespace-reexport-2/server/page": [
           "app/namespace-reexport-2/actions/action-modules.js#action",
           "app/namespace-reexport-2/nested.js#foo",
           "app/namespace-reexport-2/nested.js#getFoo",
         ],
         "app/namespace-reexport/client/page": [
           "app/namespace-reexport/client/actions.js#sharedClientLayerAction",
         ],
         "app/namespace-reexport/server/page": [
           "app/namespace-reexport/server/actions.js#sharedServerLayerAction",
           "app/namespace-reexport/server/actions.js#unusedServerLayerAction1",
           "app/namespace-reexport/server/actions.js#unusedServerLayerAction2",
         ],
       }
      `
        )
      })

      test('should keep all the action exports for namespace export case on client layer', async ({
        browser,
      }) => {
        await openPage(browser, next, '/namespace-reexport-2/client')
        const outputSize = (await cliOutput()).length

        await browser.locator('#test-1').click({ timeout: 5_000 })
        await expect
          .poll(async () => (await cliOutput()).slice(outputSize), { timeout: 3_000 })
          .toContain('action: test-1')

        await browser.locator('#test-2').click({ timeout: 5_000 })
        await expect
          .poll(async () => (await cliOutput()).slice(outputSize), { timeout: 3_000 })
          .toContain('action: test-2')
      })

      test('should keep all the action exports for namespace export case on server layer', async ({
        browser,
      }) => {
        const outputSize = (await cliOutput()).length
        await openPage(browser, next, '/namespace-reexport-2/server')

        await expect(async () => {
          const output = (await cliOutput()).slice(outputSize)
          expect(output).toContain('action: test-1')
          expect(output).toContain('action: test-2')
        }).toPass({ timeout: 3_000 })
      })
    }
  )
}
