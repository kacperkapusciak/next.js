// Ported from test/e2e/app-dir/worker-component-chunks/worker-component-chunks.test.ts
import fs from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextStart = !isNextDev && process.env.NEXT_TEST_MODE !== 'deploy'

/**
 * Builds one of the two modules that the worker shares with the pages. Each of them
 * has to be big enough to become a component chunk on its own
 * (`minComponentChunkSize`) but small enough to be merged with the other one
 * (`minChunkSize`), and together they have to exceed `minChunkSize` — see
 * next.config.js for those thresholds. Only the size of the filler matters, so it is
 * generated here instead of being checked in.
 */
function sharedModule(marker: string): string {
  const filler: string[] = []

  for (let bytes = 0, i = 0; bytes < 5600; i++) {
    const entry = `${marker}-filler-${i}-${'0123456789abcdefghijklmnopqrstuvwxyz'.repeat(2)}`
    filler.push(entry)
    bytes += entry.length
  }

  return `export const marker = ${JSON.stringify(marker)}
export const payload = ${JSON.stringify(filler)}.join('|')
`
}

// Component chunks are only emitted by Turbopack's production chunking, so there is
// nothing to cover in development or with webpack.
test.describe(
  'app dir - worker with component chunks',
  {
    skip: !(isTurbopack && isNextStart) && 'only Turbopack production builds have component chunks',
  },
  () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/worker-component-chunks/worker-component-chunks.test.ts',
      setup: {
        files: {
          app: fileRef('app'),
          'next.config.js': fileRef('next.config.js'),
          'lib/shared-with-both-pages.js': sharedModule('both-pages'),
          'lib/shared-with-one-page.js': sharedModule('one-page'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should pass a merged chunk to the worker', async () => {
      const staticDir = path.join(next.testDir, '.next/static')
      const chunkPaths = (await fs.readdir(staticDir, { recursive: true })).filter((file) =>
        /(^|\/)chunks\/.*\.js$/.test(file)
      )
      const chunks = await Promise.all(
        chunkPaths.map((chunkPath) => fs.readFile(path.join(staticDir, chunkPath), 'utf8'))
      )

      // The generated worker loader calls `createWorker` with the worker entrypoint
      // followed by the worker's chunk list. A merged chunk is passed as an object
      // (`{ path, moduleChunks }`) rather than a plain path string, which is the case
      // this fixture exists to cover: `lib/shared-with-both-pages.js` and
      // `lib/shared-with-one-page.js` are reachable from different sets of pages, so
      // they get merged into one chunk that is then split into two component chunks.
      const chunkLists = chunks.flatMap((content) => {
        const matches = content.matchAll(/turbopack-worker-[^"]+\.js",/g)
        // The chunk list follows the entrypoint, well within the next 500 characters.
        return Array.from(matches, (match) => content.slice(match.index, match.index + 500))
      })

      expect(chunkLists).not.toHaveLength(0)
      expect(chunkLists.some((chunkList) => chunkList.includes('moduleChunks'))).toBe(true)
    })

    test('should support a web worker whose chunks include a merged chunk', async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('#worker-state')).toHaveText('default')

      await browser.locator('button').first().click()

      await expect(browser.locator('#worker-state')).toHaveText(/^both-pages:\d+\|one-page:\d+$/, {
        timeout: 3_000,
      })
    })

    test('should render the pages that share modules with the worker', async ({ browser }) => {
      await openPage(browser, next, '/page-a')
      await expect(browser.locator('#both-pages')).toHaveText(/^\d+$/)
      await expect(browser.locator('#one-page')).toHaveText(/^\d+$/)

      await openPage(browser, next, '/page-b')
      await expect(browser.locator('#both-pages')).toHaveText(/^\d+$/)
    })
  }
)
