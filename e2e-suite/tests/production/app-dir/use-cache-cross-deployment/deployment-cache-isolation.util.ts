import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { execute, render$ } from './durable-cache.util.ts'

// Ported from `describeDeploymentCacheIsolation` in
// test/production/app-dir/use-cache-cross-deployment-utils.ts

export function describeDeploymentCacheIsolation(
  source: string,
  envKey: 'NEXT_DEPLOYMENT_ID' | 'BUILD_ID' | 'default'
) {
  test.describe(`use-cache-cross-deployment with ${envKey}`, () => {
    const next = createNextApp({
      source,
      setup: { disableAutoSkewProtection: true, skipStart: true },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // In the future, this assertion can be relaxed to only prevent sharing if the implementation
    // changed.
    test('should not have the same cache key across deployments', async ({ browser }) => {
      const key1 = await execute(browser, next, 'dpl-id-1', { envKey })
      const key2 = await execute(browser, next, 'dpl-id-2', { envKey })
      // Second run should not use the same key
      expect(key1.keyRoot).not.toBe(key2.keyRoot)
      expect(key1.dataRoot).not.toBe(key2.dataRoot)

      expect(key1.keyPrerender).not.toBe(key2.keyPrerender)
      expect(key1.dataPrerender).not.toBe(key2.dataPrerender)

      expect(key1.keyImportUseClient).not.toBe(key2.keyImportUseClient)
      expect(key1.dataImportUseClient).not.toBe(key2.dataImportUseClient)

      expect(key1.keyImportUseClientImage).not.toBe(key2.keyImportUseClientImage)
      expect(key1.dataImportUseClientImage).not.toBe(key2.dataImportUseClientImage)

      expect(key1.keyImportUseClientNested).not.toBe(key2.keyImportUseClientNested)
      expect(key1.dataImportUseClientNested).not.toBe(key2.dataImportUseClientNested)

      expect(key1.keyRoute).not.toBe(key2.keyRoute)
      expect(key1.dataRoute).not.toBe(key2.dataRoute)
    })

    test('should share a durable cache entry between an App Page and an API route', async () => {
      await next.call('stop')
      await next.call('start')

      try {
        const page = await render$(next, '/page-api')
        const pageValue = page('#page-api-data').text()
        expect(pageValue).not.toBe('')

        const response = await fetch(next.url + '/page-api/api')
        expect(response.status).toBe(200)
        expect(await response.text()).toBe(pageValue)

        const secondPage = await render$(next, '/page-api')
        expect(secondPage('#page-api-data').text()).toBe(pageValue)
      } finally {
        await next.call('stop')
      }
    })
  })
}
