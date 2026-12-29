import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { NextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { loadRepoHelper } from '../../../../../support/overlay.ts'

const { getContentOfPageFilesFromBuildManifest } = await loadRepoHelper<
  typeof import('../../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

export default (next: NextApp) => {
  test.describe('process.env', () => {
    test('should set process.env.NODE_ENV in production', async ({ browser }) => {
      await openPage(browser, next, '/process-env')
      await expect(browser.locator('#node-env')).toHaveText('production')
    })
  })

  test.describe('process.browser', () => {
    test('should eliminate server only code on the client', async () => {
      const allClientCodeForPage = getContentOfPageFilesFromBuildManifest(
        next.testDir,
        '/process-env'
      )
      expect(allClientCodeForPage).toMatch(/__THIS_SHOULD_ONLY_BE_DEFINED_IN_BROWSER_CONTEXT__/)
      expect(allClientCodeForPage).not.toMatch(/__THIS_SHOULD_ONLY_BE_DEFINED_IN_SERVER_CONTEXT__/)
    })

    test('should eliminate client only code on the server', async () => {
      let allServerCodeForPage = ''
      for (const folder of ['chunks', 'pages']) {
        const filesDir = path.join(next.testDir, '.next', 'server', folder)
        const files = readdirSync(filesDir, { recursive: true, encoding: 'utf8' })
        for (const file of files.filter((item) => item.endsWith('.js'))) {
          allServerCodeForPage += readFileSync(path.join(filesDir, file), 'utf8')
        }
      }

      expect(allServerCodeForPage).not.toMatch(/__THIS_SHOULD_ONLY_BE_DEFINED_IN_BROWSER_CONTEXT__/)
      expect(allServerCodeForPage).toMatch(/__THIS_SHOULD_ONLY_BE_DEFINED_IN_SERVER_CONTEXT__/)
    })
  })
}
