import fs from 'node:fs'
import path from 'node:path'
import type { Browser } from '@e2e-dev/web'
import type { NextApp } from '../../../../support/next-app.ts'
import { browserLogs } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

const { listClientChunks } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

/** `deleteBrowserDynamicChunks()` of the source's `delete-dynamic-chunk.js`. */
export async function deleteBrowserDynamicChunks(next: NextApp) {
  const distDir = path.join(next.testDir, '.next')
  const clientChunkFiles = (await listClientChunks(distDir))
    .map((file) => path.join(distDir, file))
    // filter out the js file that contains the text "large test content"
    .filter(
      (filePath) =>
        filePath.endsWith('.js') && fs.readFileSync(filePath, 'utf8').includes('large test content')
    )

  // Intended to log to help debugging tests
  console.log('Deleting client chunk files:', clientChunkFiles)
  // delete all chunk files
  for (const file of clientChunkFiles) fs.rmSync(file)
}

export async function errorLogs(browser: Browser) {
  const logs = await browserLogs(browser)
  return logs
    .filter((x) => x.source === 'error')
    .map((x) => x.message)
    .join('\n')
}
