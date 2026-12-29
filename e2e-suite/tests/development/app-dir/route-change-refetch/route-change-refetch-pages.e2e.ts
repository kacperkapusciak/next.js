// Ported from test/development/app-dir/route-change-refetch/route-change-refetch-pages.test.ts
import { existsSync } from 'node:fs'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('route-change-refetch - Pages Router', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/route-change-refetch/route-change-refetch-pages.test.ts',
    setup: { files: fileRef('fixtures/pages') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function expectStatus(pathname: string, status: number) {
    await expect
      .poll(async () => (await fetch(next.url + pathname)).status, { timeout: 15_000 })
      .toBe(status)
  }

  async function addPageAndWaitUntilServable(pathname: string) {
    await next.patchFile(
      `pages${pathname}.tsx`,
      `export default function Page() { return <p id="added">${pathname}</p> }`
    )
    await expectStatus(pathname, 200)
  }

  async function cleanupAddedPage() {
    if (existsSync(path.join(next.testDir, 'pages/zz-added.tsx'))) {
      await next.call('deleteFile', 'pages/zz-added.tsx')
      await expectStatus('/zz-added', 404)
    }
  }

  test('reloads a tab showing a 404 when that page is added', async ({ browser }) => {
    await openPage(browser, next, '/zz-added')
    await expect(browser.locator('body')).toContainText('404')

    try {
      await addPageAndWaitUntilServable('/zz-added')
      const added = browser.locator('#added').first()
      await added.waitFor({ timeout: 15_000 })
      await expect(added).toHaveText('/zz-added', { timeout: 15_000 })
    } finally {
      await cleanupAddedPage()
    }
  })

  test('reloads a tab showing a page when that page is removed', async ({ browser }) => {
    // The client only reloads when the removed page is the one it's showing,
    // which it decides by comparing the route name in the message against
    // its pathname. This also pins the naming.
    await openPage(browser, next, '/existing')
    await expect(browser.locator('#existing').first()).toHaveText('existing')

    try {
      await next.call('renameFile', 'pages/existing.tsx', 'pages/existing.bak')
      await expect(browser.locator('body')).toContainText('404', { timeout: 15_000 })
    } finally {
      if (existsSync(path.join(next.testDir, 'pages/existing.bak'))) {
        await next.call('renameFile', 'pages/existing.bak', 'pages/existing.tsx')
        await expectStatus('/existing', 200)
      }
    }
  })

  test('reloads a tab showing a dynamic route when that route is removed', async ({ browser }) => {
    // The client decides whether the removed page is the one it's showing by
    // comparing the route name in the message against its pathname, which
    // for dynamic routes is the pattern ("/posts/[id]"). This pins that the
    // announced name is the pattern too.
    await openPage(browser, next, '/posts/123')
    await expect(browser.locator('#dynamic').first()).toHaveText('dynamic 123')

    try {
      await next.call('renameFile', 'pages/posts/[id].tsx', 'pages/posts/id.bak')
      await expect(browser.locator('body')).toContainText('404', { timeout: 15_000 })
    } finally {
      if (existsSync(path.join(next.testDir, 'pages/posts/id.bak'))) {
        await next.call('renameFile', 'pages/posts/id.bak', 'pages/posts/[id].tsx')
        await expectStatus('/posts/123', 200)
      }
    }
  })

  test('refetches the route manifest exactly once when a page is added', async ({ browser }) => {
    const manifestRequests: string[] = []
    await openPage(browser, next, '/existing', {
      beforePageLoad(page) {
        page.on('request', (request) => {
          if (request.url().includes('_devPagesManifest')) {
            manifestRequests.push(request.url())
          }
        })
      },
    })
    await expect(browser.locator('#existing').first()).toHaveText('existing')
    const baseline = manifestRequests.length

    try {
      await addPageAndWaitUntilServable('/zz-added')
      await expect.poll(() => manifestRequests.length, { timeout: 15_000 }).toBe(baseline + 1)
    } finally {
      await cleanupAddedPage()
    }
  })
})
