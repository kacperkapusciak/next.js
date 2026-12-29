// Ported from test/production/app-dir/actions-tree-shaking/client-actions-tree-shaking/client-actions-tree-shaking.test.ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import vm from 'node:vm'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

interface ClientReferenceManifest {
  clientModules: Record<string, { chunks: string[] }>
  entryJSFiles: Record<string, string[]>
}

function getServerReferenceIdsFromBundle(source: string): string[] {
  // Reference IDs are strings with [0-9a-f] that are at least 32 characters long.
  // We use RegExp to find them in the bundle.
  const referenceIds = source.matchAll(/"([0-9a-f]{32,})"/g)
  return [...referenceIds].map(([, id]) => id)
}

test.describe('app-dir - client-actions-tree-shaking', () => {
  const next = createNextApp({
    source:
      'test/production/app-dir/actions-tree-shaking/client-actions-tree-shaking/client-actions-tree-shaking.test.ts',
  })

  const logs: string[] = []

  test.beforeAll(async () => {
    await next.start()
    const onLog = (log: string) => {
      logs.push(log.trim())
    }
    await next.call('on', 'stdout', onLog)
    await next.call('on', 'stderr', onLog)
  })
  test.afterAll(() => next.stop())

  test.afterEach(() => {
    logs.length = 0
  })

  const readDistFile = (file: string) =>
    readFile(path.join(next.testDir, next.distDir, file), 'utf8')

  // The repo's `getClientReferenceManifest()` needs `jest.isolateModules`.
  async function getClientReferenceManifest(route: string) {
    const context: {
      process: typeof process
      __RSC_MANIFEST?: Record<string, ClientReferenceManifest>
    } = {
      process,
    }
    vm.runInNewContext(
      await readDistFile(`server/app${route}_client-reference-manifest.js`),
      context
    )
    const manifest = context.__RSC_MANIFEST![route]
    expect(manifest.clientModules).toBeTruthy()
    return manifest
  }

  /**
   * Parses the client reference manifest for a given route and returns the client chunks
   */
  async function getClientChunks(route: string): Promise<string[]> {
    const clientManifest = await getClientReferenceManifest(route)
    const chunks = new Set<string>()
    if (isTurbopack) {
      // These only exist for turbopack and are encoded as files
      // entryJSFiles is a map of module name to a set of chunks relative to `.next`
      for (const entries of Object.values(clientManifest.entryJSFiles)) {
        for (const chunk of entries) {
          chunks.add(chunk)
        }
      }
      // clientModules is a mapping from module name to a set of URLs
      // So strip that prefix and add it to the chunks
      for (const clientModule of Object.values(clientManifest.clientModules)) {
        for (const chunk of clientModule.chunks) {
          chunks.add(new URL(chunk, next.url).pathname.replace('/_next/', ''))
        }
      }
    } else {
      // webpack doens't use entryJSFiles, so we need to use clientModules but the format is different.
      // chunks is a sequence of 'chunk-id', chunk-path pairs, so we need to skip the chunk-id
      for (const clientModule of Object.values(clientManifest.clientModules)) {
        for (let i = 1; i < clientModule.chunks.length; i += 2) {
          chunks.add(clientModule.chunks[i])
        }
      }
    }
    return Array.from(chunks)
  }

  async function getBundleIds(route: string) {
    const files = await getClientChunks(route)
    const contents = await Promise.all(files.map(readDistFile))
    return contents.flatMap(getServerReferenceIdsFromBundle)
  }

  test('should not bundle unused server reference id in client bundles', async () => {
    const bundle1Ids = await getBundleIds('/route-1/page')
    const bundle2Ids = await getBundleIds('/route-2/page')
    const bundle3Ids = await getBundleIds('/route-3/page')

    // Bundle 1 and 2 should only have one ID.
    expect(bundle1Ids).toHaveLength(1)
    expect(bundle2Ids).toHaveLength(1)
    expect(bundle1Ids[0]).not.toEqual(bundle2Ids[0])

    // Bundle 3 should have no IDs.
    expect(bundle3Ids).toHaveLength(0)
  })

  // Test the application
  test('should trigger actions correctly', async ({ browser }) => {
    await openPage(browser, next, '/route-1')
    await browser.locator('#submit').click({ timeout: 5_000 })

    await expect.poll(() => logs.join('\n'), { timeout: 3_000 }).toContain('This is action foo')

    await openPage(browser, next, '/route-2')
    await browser.locator('#submit').click({ timeout: 5_000 })

    await expect.poll(() => logs.join('\n'), { timeout: 3_000 }).toContain('This is action bar')
  })
})
