// Ported from test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-source.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  execute,
  seedDurableCache,
  setupDurableCacheFixture,
  textOf,
  type Execution,
} from './durable-cache.util.ts'

// durableUseCacheEntries is only supported in Turbopack
test.describe(
  'use-cache-cross-deployment with durableUseCacheEntries',
  { skip: !isTurbopack && 'Turbopack only' },
  () => {
    const next = setupDurableCacheFixture(
      'test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-source.test.ts'
    )
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // The source seeds in `beforeAll`, which has no browser here. The first test
    // gets that hook's 240 s on top of its own.
    let key1!: Execution
    test.beforeEach(async ({ browser }) => {
      if (key1) return
      test.setTimeout(480_000)
      key1 = await seedDurableCache(browser, next)
    })

    const changeClientComponent = (content: string | undefined) =>
      content!
        .replace('Client Component A', 'Client Component B')
        .replace('Button clicked', 'Handle clicked')

    async function expectChangedClientComponent(browser: Browser, path: string) {
      await openPage(browser, next, path)
      expect(await textOf(browser, 'title')).toBe('Client Component B')
      await browser.locator('button').first().click({ timeout: 5_000 })
      await browser.locator('#state').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#state')).toHaveText('Handle clicked')
    }

    test('should recompute when transitive implementation changes', async ({ browser }) => {
      const value = String(Math.random())
      await next.patchFile(
        'app/logic.ts',
        `export function getDate() {
  return ${JSON.stringify(value)}
}`,
        async () => {
          const key2 = await execute(browser, next, 'dpl-id-2')
          // Should not be the same key (because the implementation did change)
          expect(key1.keyRoot).not.toBe(key2.keyRoot)
          expect(key1.dataRoot).not.toBe(key2.dataRoot)
          expect(key2.dataRoot).toBe(value)

          expect(key1.keyPrerender).not.toBe(key2.keyPrerender)
          expect(key1.dataPrerender).not.toBe(key2.dataPrerender)
          expect(key2.dataPrerender).toBe(value)

          expect(key1.keyImportUseClient).not.toBe(key2.keyImportUseClient)
          expect(key1.dataImportUseClient).not.toBe(key2.dataImportUseClient)
          expect(key2.dataImportUseClient).toBe(value)

          expect(key1.keyImportUseClientImage).not.toBe(key2.keyImportUseClientImage)
          expect(key1.dataImportUseClientImage).not.toBe(key2.dataImportUseClientImage)
          expect(key2.dataImportUseClientImage).toBe(value)

          expect(key1.keyImportUseClientNested).not.toBe(key2.keyImportUseClientNested)
          expect(key1.dataImportUseClientNested).not.toBe(key2.dataImportUseClientNested)
          expect(key2.dataImportUseClientNested).toBe(value)

          expect(key1.keyRoute).not.toBe(key2.keyRoute)
          expect(key1.dataRoute).not.toBe(key2.dataRoute)
          expect(key2.dataRoute).toBe(value)
        }
      )
    })

    // TODO when serializing server reference arguments, we need to include the server reference's
    // entropy in the argument-part of the cache key.
    // But currently, you cannot do anything with the passed server reference anyway.
    test(
      'should recompute when a use cache reference argument changes',
      {
        skip: "TODO: the cache key does not include the server reference's entropy",
      },
      async ({ browser }) => {
        await next.patchFile(
          'app/argument-use-cache/action.ts',
          (content) => content!.replace("return 'first'", "return 'second'"),
          async () => {
            const key2 = await execute(browser, next, 'dpl-id-2')

            expect(key1.keyArgumentUseCache).not.toBe(key2.keyArgumentUseCache)
            expect(key1.dataArgumentUseCache).not.toBe(key2.dataArgumentUseCache)
          }
        )
      }
    )

    // TODO when serializing server reference arguments, we need to include the server reference's
    // entropy in the argument-part of the cache key.
    // But currently, you cannot do anything with the passed server reference anyway.
    // Furthermore, we need to compute the metadata information for `use cache` functions as well.
    test(
      'should recompute when a use server reference argument changes',
      {
        skip: "TODO: the cache key does not include the server reference's entropy",
      },
      async ({ browser }) => {
        await next.patchFile(
          'app/argument-use-server/action.ts',
          (content) => content!.replace("return 'first'", "return 'second'"),
          async () => {
            const key2 = await execute(browser, next, 'dpl-id-2')

            expect(key1.keyArgumentUseServer).not.toBe(key2.keyArgumentUseServer)
            expect(key1.dataArgumentUseServer).not.toBe(key2.dataArgumentUseServer)
          }
        )
      }
    )

    test('should still work when imported client reference changes', async ({ browser }) => {
      await next.patchFile('app/import-use-client/client.tsx', changeClientComponent, async () => {
        const key2 = await execute(browser, next, 'dpl-id-2')

        expect(key1.keyRoot).toBe(key2.keyRoot)
        expect(key1.dataRoot).toBe(key2.dataRoot)

        expect(key1.keyPrerender).toBe(key2.keyPrerender)
        expect(key1.dataPrerender).toBe(key2.dataPrerender)

        expect(key1.keyRoute).toBe(key2.keyRoute)
        expect(key1.dataRoute).toBe(key2.dataRoute)

        expect(key1.keyImportUseClient).toBe(key2.keyImportUseClient)
        expect(key1.dataImportUseClient).toBe(key2.dataImportUseClient)

        expect(key1.keyImportUseClientNested).toBe(key2.keyImportUseClientNested)
        expect(key1.dataImportUseClientNested).toBe(key2.dataImportUseClientNested)

        await expectChangedClientComponent(browser, '/import-use-client')
      })
    })

    test('should still work when a client reference argument changes', async ({ browser }) => {
      // The client reference is passed as an opaque argument. Instead, we need to make sure that
      // the client reference still uses the up-to-date chunks.

      await next.patchFile(
        'app/argument-use-client/client.tsx',
        changeClientComponent,
        async () => {
          const key2 = await execute(browser, next, 'dpl-id-2')

          expect(key1.keyArgumentUseClient).toBe(key2.keyArgumentUseClient)
          expect(key1.dataArgumentUseClient).toBe(key2.dataArgumentUseClient)

          await expectChangedClientComponent(browser, '/argument-use-client')
        }
      )
    })
  }
)
