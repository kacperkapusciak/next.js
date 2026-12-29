// Ported from test/development/app-dir/dev-validation-worker-client-references/dev-validation-worker-client-references.test.ts
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isTurbopack, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay } from '../../../../support/overlay.ts'

const { getDevCliValidationOutput } = await loadRepoHelper<
  typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')
>('test/lib/e2e-utils/instant-validation.ts')

interface ClientReferenceManifest {
  clientModules: Record<string, { id: string | number }>
  rscModuleMapping: Record<string | number, Record<string, { chunks: string[] }>>
}

/** `getClientReferenceManifest()` of `next-test-utils`, which needs Jest's module registry. */
function getClientReferenceManifest(next: NextApp, route: string): ClientReferenceManifest {
  const manifestPath = path.join(
    next.testDir,
    next.distDir,
    `server/app${route}_client-reference-manifest.js`
  )
  // The file sets `globalThis.__RSC_MANIFEST`.
  const context: { __RSC_MANIFEST?: Record<string, ClientReferenceManifest> } = {}
  vm.runInNewContext(readFileSync(manifestPath, 'utf8'), context)
  return context.__RSC_MANIFEST![route]
}

/**
 * Returns the `rscModuleMapping` chunks of the route's own `client.tsx` proxy.
 */
function getProxyRscChunks(next: NextApp, route: string): readonly string[] {
  const manifest = getClientReferenceManifest(next, `${route}/page`)
  const clientModule = Object.entries(manifest.clientModules).find(([key]) =>
    key.includes(`app${route}/client.tsx`)
  )
  expect(clientModule).toBeDefined()
  const rscEntry = manifest.rscModuleMapping[clientModule![1].id]
  expect(rscEntry).toBeDefined()
  // Copied, because the array comes from the manifest's own realm.
  return [...rscEntry['*'].chunks]
}

// The validation worker is only supported with Turbopack. With Webpack,
// validation runs in process, and must pass as well. The RSC chunks of client
// reference proxies are only emitted by Turbopack, so their assertions are
// Turbopack-only.
test.describe('dev-validation-worker-client-references', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/dev-validation-worker-client-references/dev-validation-worker-client-references.test.ts',
    setup: { skipStart: true, env: { NEXT_TEST_LOG_VALIDATION: '1' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // Start a fresh worker for each route. Updates from compiling a later route
  // can otherwise register its proxy in the worker before validation starts.
  test.beforeEach(() => next.call<void>('start'))
  test.afterEach(() => next.call<void>('stop'))

  for (const pathname of ['/async-import', '/nested-import', '/next-dynamic']) {
    test(`validates a dynamically imported client component at ${pathname}`, async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, pathname)
      await expect(browser.locator('#client').first()).toHaveText('Hello from client')

      // The worker must validate the transported Flight without executing the
      // server component's dynamic imports again.
      expect(
        await getDevCliValidationOutput(await browser.url(), () =>
          next.cliOutput.slice(outputIndex)
        )
      ).toBe('')
      await overlay(browser).waitForNoErrorToast()

      if (!isTurbopack) return

      // The proxy is not in the RSC entry chunks, so the manifest lists the
      // RSC chunks that contain it.
      expect(getProxyRscChunks(next, pathname)).not.toEqual([])
    })
  }

  test('needs no extra RSC chunks for a client component in the entry chunks', async ({
    browser,
  }) => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    await openPage(browser, next, '/direct-import')
    await expect(browser.locator('#client').first()).toHaveText('Hello from client')
    expect(
      await getDevCliValidationOutput(await browser.url(), () => next.cliOutput.slice(outputIndex))
    ).toBe('')
    await overlay(browser).waitForNoErrorToast()

    if (isTurbopack) {
      expect(getProxyRscChunks(next, '/direct-import')).toEqual([])
    }
  })
})

// Only meaningful with Turbopack: Webpack never runs the validation worker,
// and doesn't emit RSC chunks for client reference proxies.
test.describe(
  'dev-validation-worker-client-references (worker disabled)',
  { skip: forceGate('turbopack') },
  () => {
    const next = createNextApp({
      source:
        'test/development/app-dir/dev-validation-worker-client-references/dev-validation-worker-client-references.test.ts',
      setup: {
        overrideFiles: {
          'next.config.ts': `
        import type { NextConfig } from 'next'

        const nextConfig: NextConfig = {
          cacheComponents: true,
          experimental: {
            devValidationWorker: false,
          },
        }

        export default nextConfig
      `,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('still emits RSC chunks for client reference proxies', async ({ browser }) => {
      await openPage(browser, next, '/async-import')
      await expect(browser.locator('#client').first()).toHaveText('Hello from client')
      expect(getProxyRscChunks(next, '/async-import')).not.toEqual([])
    })
  }
)
