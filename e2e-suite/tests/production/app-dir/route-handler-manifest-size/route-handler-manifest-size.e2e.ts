// Ported from test/production/app-dir/route-handler-manifest-size/route-handler-manifest-size.test.ts
import { createRequire } from 'node:module'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

interface ClientReferenceManifest {
  clientModules: Record<string, unknown>
  ssrModuleMapping?: unknown
  rscModuleMapping?: unknown
}

const require = createRequire(import.meta.url)

test.describe('route-handler-manifest-size', () => {
  const next = createNextApp({
    source:
      'test/production/app-dir/route-handler-manifest-size/route-handler-manifest-size.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  /** Loads the client reference manifest of a route, like the helper in `next-test-utils`. */
  async function getClientReferenceManifest(route: string): Promise<ClientReferenceManifest> {
    const modulePath = require.resolve(
      path.join(
        await next.get<string>('testDir'),
        await next.get<string>('distDir'),
        `server/app${route}_client-reference-manifest.js`
      )
    )
    const scope = globalThis as { __RSC_MANIFEST?: Record<string, ClientReferenceManifest> }

    // Loading the manifest sets `globalThis.__RSC_MANIFEST`.
    delete scope.__RSC_MANIFEST
    delete require.cache[modulePath]
    require(modulePath)

    const manifest = scope.__RSC_MANIFEST![route]

    // Sanity check
    expect(
      manifest.clientModules || manifest.ssrModuleMapping || manifest.rscModuleMapping
    ).toBeDefined()

    return manifest
  }

  /**
   * Gets the module paths from clientModules
   */
  function getClientModulePaths(manifest: ClientReferenceManifest): string[] {
    return Object.keys(manifest.clientModules)
  }

  if (!isNextDev) {
    test('should not include page client components in pure route handler manifest', async () => {
      const manifest = await getClientReferenceManifest('/api/hello/route')
      const modulePaths = getClientModulePaths(manifest)

      // The pure route handler should NOT contain client components from the page
      const hasButton = modulePaths.some((p) => p.includes('Button'))
      const hasModal = modulePaths.some((p) => p.includes('Modal'))
      const hasDropdown = modulePaths.some((p) => p.includes('Dropdown'))

      expect(hasButton).toBe(false)
      expect(hasModal).toBe(false)
      expect(hasDropdown).toBe(false)
    })

    test('should include page client components in page manifest', async () => {
      const manifest = await getClientReferenceManifest('/page')
      const modulePaths = getClientModulePaths(manifest)

      // The page should contain its client components
      const hasButton = modulePaths.some((p) => p.includes('Button'))
      const hasModal = modulePaths.some((p) => p.includes('Modal'))
      const hasDropdown = modulePaths.some((p) => p.includes('Dropdown'))

      expect(hasButton).toBe(true)
      expect(hasModal).toBe(true)
      expect(hasDropdown).toBe(true)
    })

    test('should have significantly smaller manifest for pure route handler compared to page', async () => {
      const routeManifest = await getClientReferenceManifest('/api/hello/route')
      const pageManifest = await getClientReferenceManifest('/page')

      const routeModuleCount = Object.keys(routeManifest.clientModules).length
      const pageModuleCount = Object.keys(pageManifest.clientModules).length

      // Route handler should have fewer client modules than the page
      // (ideally 0 for a pure route handler, but allowing some for internal modules)
      expect(routeModuleCount).toBeLessThan(pageModuleCount)
    })

    test('should not include page components in route handler that imports client module', async () => {
      const manifest = await getClientReferenceManifest('/api-with-client/route')
      const modulePaths = getClientModulePaths(manifest)

      // Route handler should NOT have unrelated client components from the page
      // (even if it imports its own client module)
      const hasButton = modulePaths.some((p) => p.includes('Button'))
      const hasModal = modulePaths.some((p) => p.includes('Modal'))
      const hasDropdown = modulePaths.some((p) => p.includes('Dropdown'))

      expect(hasButton).toBe(false)
      expect(hasModal).toBe(false)
      expect(hasDropdown).toBe(false)
    })
  }

  // Functional tests that work in both dev and production
  test('should respond correctly from pure route handler', async () => {
    const res = await fetch(next.url + '/api/hello')
    expect(res.status).toBe(200)
    const json = (await res.json()) as { message: string }
    expect(json.message).toBe('Hello from pure route handler')
  })

  test('should render page with client components', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('h1').first()).toHaveText('Page with Client Components')
  })
})
