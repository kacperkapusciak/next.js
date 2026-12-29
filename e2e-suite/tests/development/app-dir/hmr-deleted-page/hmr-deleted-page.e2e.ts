// Ported from test/development/app-dir/hmr-deleted-page/hmr-deleted-page.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { loadRepoHelper, overlay, overlayBrowser } from '../../../../support/overlay.ts'

const { waitForHydration } = await loadRepoHelper<
  typeof import('../../../../../test/lib/development-sandbox.ts')
>('test/lib/development-sandbox.ts')

test.describe('hmr-deleted-page', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/hmr-deleted-page/hmr-deleted-page.test.ts',
    setup: { files: { app: fileRef('app') } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (pathname: string) => (await fetch(next.url + pathname)).text()
  const readManifest = async () =>
    JSON.parse(await next.call<string>('readFile', '.next/dev/server/app-paths-manifest.json'))

  test('should not show errors for a deleted page', async ({ browser }) => {
    await openPage(browser, next, '/page')
    await expect(browser.locator('p').first()).toHaveText('nested hello world')

    await next.call('deleteFile', 'app/page/test.tsx')
    await next.call('deleteFile', 'app/page/style.css')
    await waitForHydration(overlayBrowser(browser))

    await overlay(browser).waitForRedbox()

    await next.call('deleteFile', 'app/page')
    await waitForHydration(overlayBrowser(browser))

    await overlay(browser).waitForNoRedbox()
    await expect(browser.locator('h1').first()).toHaveText('404')
  })

  test('should discard manifests for deleted pages', async () => {
    expect(await render('/en/project')).toContain('old localized project route')
    expect(await render('/en/project/acme/home')).toContain('old localized home route')

    const initialAppPathsManifest = await readManifest()
    expect(initialAppPathsManifest['/[locale]/project/page']).toBe('app/[locale]/project/page.js')
    expect(initialAppPathsManifest['/[locale]/project/[projectId]/home/page']).toBe(
      'app/[locale]/project/[projectId]/home/page.js'
    )

    await next.call('deleteFile', 'app/[locale]/project/page.tsx')
    await next.call('deleteFile', 'app/[locale]/project/[projectId]/home/page.tsx')
    await next.patchFile(
      'app/[locale]/project/[[...slug]]/page.tsx',
      `export default function ProjectCatchAllPage() {
        return <main>new localized project catch-all</main>
      }`
    )

    await expect(async () => {
      for (const pathname of [
        '/en/project',
        '/en/project/acme/home',
        '/en/project/acme/schedule',
      ]) {
        const response = await fetch(next.url + pathname)
        expect(response.status).toBe(200)
        expect(await response.text()).toContain('new localized project catch-all')
      }

      const appPathsManifest = await readManifest()
      expect(appPathsManifest['/[locale]/project/[[...slug]]/page']).toBe(
        'app/[locale]/project/[[...slug]]/page.js'
      )
      expect(appPathsManifest['/[locale]/project/page']).toBeUndefined()
      expect(appPathsManifest['/[locale]/project/[projectId]/home/page']).toBeUndefined()
    }).toPass({ timeout: 3_000 })
  })
})
