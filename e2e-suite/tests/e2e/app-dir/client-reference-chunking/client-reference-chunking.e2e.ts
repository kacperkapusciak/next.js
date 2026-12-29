// Ported from test/e2e/app-dir/client-reference-chunking/client-reference-chunking.test.ts
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

interface ClientReferenceManifest {
  // A merged chunk is a `[url, componentPaths, componentSizes]` tuple.
  clientModules: Record<
    string,
    { chunks: ReadonlyArray<string | readonly [string, ...unknown[]]>; [key: string]: unknown }
  >
  ssrModuleMapping?: unknown
  rscModuleMapping?: unknown
}

const require = createRequire(import.meta.url)

test.describe('client-reference-chunking', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/client-reference-chunking/client-reference-chunking.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  /** Loads the client reference manifest of a route, like the helper in `next-test-utils`. */
  function getClientReferenceManifest(route: string): ClientReferenceManifest {
    const modulePath = require.resolve(
      path.join(next.testDir, next.distDir, `server/app${route}_client-reference-manifest.js`)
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

  // In Turbopack development, each page has its own HMR chunk list, which is appended to the
  // chunks of every client reference so that a client-side navigation subscribes to it. It is
  // listed under `rootMainFilesTree[route]` in the page's build manifest, in addition to the
  // shared `rootMainFiles`.
  function getPageHmrChunks(route: string): Set<string> {
    if (!isNextDev || !isTurbopack) {
      return new Set()
    }
    const buildManifestPath = path.join(
      next.testDir,
      next.distDir,
      `server/app${route}/build-manifest.json`
    )
    const { rootMainFiles, rootMainFilesTree } = JSON.parse(
      readFileSync(buildManifestPath, 'utf8')
    ) as {
      rootMainFiles: string[]
      rootMainFilesTree?: Record<string, string[]>
    }
    const sharedFiles = new Set(rootMainFiles)
    return new Set(
      (rootMainFilesTree?.[route] ?? [])
        .filter((file) => !sharedFiles.has(file))
        .map((file) => `/_next/${file}`)
    )
  }

  // Returns the client modules of the route, without the route's own HMR chunk list.
  function getClientModules(route: string) {
    const { clientModules } = getClientReferenceManifest(route)
    const hmrChunks = getPageHmrChunks(route)
    return Object.fromEntries(
      Object.entries(clientModules).map(([key, entry]) => [
        key,
        {
          ...entry,
          chunks: entry.chunks.filter(
            (chunk) => !hmrChunks.has(typeof chunk === 'string' ? chunk : chunk[0])
          ),
        },
      ])
    )
  }

  test('should use the same chunks for client references across routes', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/issue"]').first().click()

    await expect(browser.locator('body')).toContainText('Welcome to the Issue Page')

    // These two routes have the same client component references, so these should be exactly the
    // same (especially the `chunks` field). Only the routes' own HMR chunk lists may differ.
    expect(getClientModules('/page')).toEqual(getClientModules('/issue/page'))
  })
})
