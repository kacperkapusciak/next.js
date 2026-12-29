// Ported from test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-reuse.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import {
  execute,
  render$,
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
      'test/production/app-dir/use-cache-cross-deployment/use-cache-cross-deployment-durable-reuse.test.ts'
    )
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // The source seeds in `beforeAll`, which has no browser here. The first test
    // gets that hook's 240 s on top of its own.
    let seeded = false
    test.beforeEach(async ({ browser }) => {
      if (seeded) return
      test.setTimeout(480_000)
      await seedDurableCache(browser, next)
      seeded = true
    })

    test.describe('behavioral tests', () => {
      test('client component should return baseline', async ({ browser }) => {
        await openPage(browser, next, '/import-use-client')
        expect(await textOf(browser, 'title')).toBe('Client Component A')
        await browser.locator('button').first().click({ timeout: 5_000 })
        await browser.locator('#state').waitFor({ timeout: 5_000 })
        await expect(browser.locator('#state')).toHaveText('Button clicked')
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

      test('should not share a durable cache entry returning an asset URL between an App Page and an API route', async () => {
        await next.call('stop')
        await next.call('start')

        try {
          const page = await render$(next, '/page-api-url')
          const pageValue = page('#page-api-url').text()
          expect(pageValue).toMatch(/^\/_next\/static\/media\//)

          const response = await fetch(next.url + '/page-api-url/api')
          expect(response.status).toBe(200)
          const apiValue = await response.text()
          expect(apiValue).toMatch(/^file:\/\//)
          // Even with identical source code and arguments, the asset URL is
          // resolved in a different chunking context and must not reuse the entry.
          expect(apiValue).not.toBe(pageValue)

          const secondPage = await render$(next, '/page-api-url')
          expect(secondPage('#page-api-url').text()).toBe(pageValue)
          const secondResponse = await fetch(next.url + '/page-api-url/api')
          expect(secondResponse.status).toBe(200)
          expect(await secondResponse.text()).toBe(apiValue)
        } finally {
          await next.call('stop')
        }
      })
    })

    test.describe('durable cache reuse across deployments', () => {
      let key1: Execution
      let key2: Execution
      let executed = false
      test.beforeEach(async ({ browser }) => {
        if (executed) return
        test.setTimeout(480_000)
        await next.call('stop')
        key1 = await execute(browser, next, 'dpl-id-1', { includeRuntimeEntrypoints: true })
        key2 = await execute(browser, next, 'dpl-id-2', { includeRuntimeEntrypoints: true })
        executed = true
      })

      test.afterAll(async () => {
        await next.call('stop')
      })

      test('should not recompute when nothing changes', () => {
        // The root page renders at request time and lives in a route group.
        expect(key1.keyRoot).toBe(key2.keyRoot)
        expect(key1.dataRoot).toBe(key2.dataRoot)

        // The prerender page also lives in a route group.
        expect(key1.keyPrerender).toBe(key2.keyPrerender)
        expect(key1.dataPrerender).toBe(key2.dataPrerender)

        expect(key1.keyRoute).toBe(key2.keyRoute)
        expect(key1.dataRoute).toBe(key2.dataRoute)

        expect(key1.keyImportUseClient).toBe(key2.keyImportUseClient)
        expect(key1.dataImportUseClient).toBe(key2.dataImportUseClient)

        expect(key1.keyImportUseClientImage).toBe(key2.keyImportUseClientImage)
        expect(key1.dataImportUseClientImage).toBe(key2.dataImportUseClientImage)
        expect(key1.imageSrc).toContain('dpl=dpl-id-1')
        expect(key2.imageSrc).toContain('dpl=dpl-id-2')

        expect(key1.keyImportUseClientNested).toBe(key2.keyImportUseClientNested)
        expect(key1.dataImportUseClientNested).toBe(key2.dataImportUseClientNested)
      })

      for (const [name, kind] of [
        ['generateMetadata', 'metadata'],
        ['generateViewport', 'viewport'],
        ['a grouped route handler', 'route'],
        ['a parallel route', 'parallel'],
        ['an intercepted route', 'intercept'],
      ]) {
        test(`should reuse durable entries in ${name}`, () => {
          expect(key1.runtimeValues[kind]).toBeTruthy()
          expect(key2.runtimeValues[kind]).toBe(key1.runtimeValues[kind])
        })
      }

      // TODO This is the usual case of RSC -> client component -> server action
      test('should reuse durable entries in a Server Action', { skip: forceGate('TODO') }, () => {
        expect(key1.runtimeValues.action).toBeTruthy()
        expect(key2.runtimeValues.action).toBe(key1.runtimeValues.action)
      })

      for (const [name, route] of [
        ['layout generateStaticParams', 'generator-layout'],
        ['child generateStaticParams', 'generator-layout'],
        ['route-handler generateStaticParams', 'generator-route'],
        ['generateSitemaps', 'generator-sitemap'],
        ['generateImageMetadata', 'generator-image'],
        ['page generateStaticParams', 'static-params'],
      ]) {
        test(`should reuse durable entries in ${name}`, () => {
          expect(key1.prerenderedRoutes[route].value).toBeTruthy()
          expect(key2.prerenderedRoutes[route]).toEqual(key1.prerenderedRoutes[route])
        })
      }
    })
  }
)
