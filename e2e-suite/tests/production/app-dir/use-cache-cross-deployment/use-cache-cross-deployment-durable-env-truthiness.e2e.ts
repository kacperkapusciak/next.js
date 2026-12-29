// Ported from test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-env-truthiness.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { isTurbopack } from '../../../../support/next-app.ts'
import {
  execute,
  render$,
  seedDurableCache,
  setupDurableCacheFixture,
} from './durable-cache.util.ts'

// durableUseCacheEntries is only supported in Turbopack
test.describe(
  'use-cache-cross-deployment with durableUseCacheEntries',
  { skip: !isTurbopack && 'Turbopack only' },
  () => {
    const next = setupDurableCacheFixture(
      'test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-env-truthiness.test.ts'
    )
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function readData(pathname: string) {
      // These elements contain server-rendered data; no client interaction is
      // needed to observe the cache lookup and its resulting value.
      const data = (await render$(next, pathname))('#data')
      expect(data.length).toBe(1)
      return data.text()
    }

    // The source seeds in `beforeAll`, which has no browser here. The first test
    // gets that hook's 240 s on top of its own.
    let seeded = false
    test.beforeEach(async ({ browser }) => {
      if (seeded) return
      test.setTimeout(480_000)
      await seedDurableCache(browser, next, readData)
      seeded = true
    })

    test('should recompute when runtime env var truthiness changes', async ({ browser }) => {
      const executeDeployment = (id: string, env: Record<string, string>) =>
        execute(browser, next, id, { env, readData })

      await next.patchFile(
        'app/logic.ts',
        `export function getDate() {
  return new Date().toISOString() + ':' + Boolean(process.env.FOOBAR)
}`,
        async () => {
          const unset = await executeDeployment('dpl-id-unset', {})
          const falsy = await executeDeployment('dpl-id-falsy', { FOOBAR: '' })

          // unset -> falsy revalidates
          expect(unset.keyRoot).not.toBe(falsy.keyRoot)
          expect(unset.dataRoot).not.toBe(falsy.dataRoot)
          expect(unset.dataRoot).toMatch(/:false$/)

          const truthy1 = await executeDeployment('dpl-id-truthy-1', { FOOBAR: 'truthy-1' })

          // falsy -> truthy revalidates
          expect(falsy.keyRoot).not.toBe(truthy1.keyRoot)
          expect(falsy.dataRoot).not.toBe(truthy1.dataRoot)
          expect(falsy.dataRoot).toMatch(/:false$/)
          expect(truthy1.dataRoot).toMatch(/:true$/)

          const truthy2 = await executeDeployment('dpl-id-truthy-2', { FOOBAR: 'truthy-2' })

          // truthy -> different truthy DOESN'T revalidate
          expect(truthy1.keyRoot).toBe(truthy2.keyRoot)
          expect(truthy1.dataRoot).toBe(truthy2.dataRoot)
        }
      )
    })
  }
)
