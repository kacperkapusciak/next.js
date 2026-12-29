// Ported from test/development/app-dir/route-change-refetch/route-change-refetch.test.ts
import { existsSync } from 'node:fs'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'

// The client decides whether an announcement is about the page it's showing by
// comparing the announced name against its pathname, so the name has to be the
// route ("/zz-added"), not the entrypoint ("/zz-added/page").
function recordRouteAnnouncements(announcements: string[]) {
  return (page: LivePage) => {
    page.on('websocket', (ws) => {
      if (!ws.url().includes('/_next/hmr')) {
        return
      }
      ws.on('framereceived', (frame) => {
        const payload =
          typeof frame.payload === 'string' ? frame.payload : frame.payload.toString('utf8')
        let message: { type?: string; data?: unknown[] }
        try {
          message = JSON.parse(payload)
        } catch {
          return
        }
        if (message.type === 'addedPage' || message.type === 'removedPage') {
          announcements.push(`${message.type} ${message.data?.[0]}`)
        }
      })
    })
  }
}

const notFoundText = 'This page could not be found'

/** `retry(() => elementById(id).text(), 15_000)`. */
async function expectTextAfterChange(browser: Browser, selector: string, text: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 15_000 })
  await expect(element).toHaveText(text, { timeout: 15_000 })
}

test.describe('route-change-refetch - App Router', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/route-change-refetch/route-change-refetch.test.ts',
    setup: { files: fileRef('fixtures/app') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const exists = (filename: string) => existsSync(path.join(next.testDir, filename))

  async function expectStatus(pathname: string, status: number) {
    await expect
      .poll(async () => (await fetch(next.url + pathname)).status, { timeout: 15_000 })
      .toBe(status)
  }

  async function addPageAndWaitUntilServable(pathname: string) {
    await next.patchFile(
      `app${pathname}/page.tsx`,
      `export default function Page() { return <p id="added">${pathname}</p> }`
    )
    await expectStatus(pathname, 200)
  }

  // Wait for the removal to land. A change that's still propagating when the
  // test ends gets announced during the next test, which makes that test's tab
  // refetch when it never asked for it.
  async function cleanupAddedPage() {
    if (exists('app/zz-added')) {
      await next.call('deleteFile', 'app/zz-added/page.tsx')
      await expectStatus('/zz-added', 404)
    }
  }

  test('announces an added page under its route name, and announces nothing else', async ({
    browser,
  }) => {
    const announcements: string[] = []
    await openPage(browser, next, '/existing', {
      beforePageLoad: recordRouteAnnouncements(announcements),
    })
    await expect(browser.locator('#existing').first()).toHaveText('existing')

    try {
      await addPageAndWaitUntilServable('/zz-added')
      await expect.poll(() => announcements, { timeout: 15_000 }).toEqual(['addedPage /zz-added'])
      // Announcing a route that didn't change makes every tab showing it
      // refetch for nothing.
      await wait(1000)
      expect(announcements).toEqual(['addedPage /zz-added'])
    } finally {
      await cleanupAddedPage()
    }
  })

  test('updates a tab showing a 404 when that page is added', async ({ browser }) => {
    // Regression test: a route that sorts after all existing ones used to
    // not be announced.
    await openPage(browser, next, '/zz-added')
    await expect(browser.locator('body')).toContainText(notFoundText)

    try {
      await addPageAndWaitUntilServable('/zz-added')
      // If the tab reacts to the announcement before the server can serve
      // the page, it gets the 404 again and stays there — a pre-existing
      // bug that's being fixed separately. Editing the page makes the
      // server announce again, now that the page can be served.
      // TODO: Remove these edits (in the tests below too) once that bug is
      // fixed; these tests then cover it directly.
      await next.patchFile(
        'app/zz-added/page.tsx',
        `export default function Page() { return <p id="added" data-rev="2">/zz-added</p> }`
      )
      await expectTextAfterChange(browser, '#added', '/zz-added')
    } finally {
      await cleanupAddedPage()
    }
  })

  test('updates a tab showing a page when that page is removed', async ({ browser }) => {
    const announcements: string[] = []
    await openPage(browser, next, '/existing', {
      beforePageLoad: recordRouteAnnouncements(announcements),
    })
    await expect(browser.locator('#existing').first()).toHaveText('existing')

    try {
      await next.call('renameFile', 'app/existing/page.tsx', 'app/existing/page.bak')
      await expect(browser.locator('body')).toContainText(notFoundText, { timeout: 15_000 })
      expect(announcements).toEqual(['removedPage /existing'])
    } finally {
      if (exists('app/existing/page.bak')) {
        await next.call('renameFile', 'app/existing/page.bak', 'app/existing/page.tsx')
        await expectStatus('/existing', 200)
      }
    }
  })

  test('updates a tab showing a page that is renamed', async ({ browser }) => {
    // A rename keeps the number of routes the same, so a diff that only
    // compares how many there are sees no change at all.
    const announcements: string[] = []
    await openPage(browser, next, '/renamed-a', {
      beforePageLoad: recordRouteAnnouncements(announcements),
    })
    await expect(browser.locator('#renamed').first()).toHaveText('renamed')

    try {
      await next.call('renameFile', 'app/renamed-a', 'app/renamed-b')
      await expect(browser.locator('body')).toContainText(notFoundText, { timeout: 15_000 })
      await expect
        .poll(() => [...announcements].sort(), { timeout: 15_000 })
        .toEqual(['addedPage /renamed-b', 'removedPage /renamed-a'])
    } finally {
      if (exists('app/renamed-b')) {
        await next.call('renameFile', 'app/renamed-b', 'app/renamed-a')
        await expectStatus('/renamed-a', 200)
      }
    }
  })

  test('updates a tab showing a 404 when a dynamic route that matches is added', async ({
    browser,
  }) => {
    await openPage(browser, next, '/docs/abc')
    await expect(browser.locator('body')).toContainText(notFoundText)

    try {
      await next.patchFile(
        'app/docs/[slug]/page.tsx',
        `export default async function Page(props: {
          params: Promise<{ slug: string }>
        }) {
          const { slug } = await props.params
          return <p id="added">{slug}</p>
        }`
      )
      await expectStatus('/docs/abc', 200)
      await next.patchFile(
        'app/docs/[slug]/page.tsx',
        `export default async function Page(props: {
          params: Promise<{ slug: string }>
        }) {
          const { slug } = await props.params
          return <p id="added" data-rev="2">{slug}</p>
        }`
      )
      await expectTextAfterChange(browser, '#added', 'abc')
    } finally {
      if (exists('app/docs')) {
        await next.call('deleteFile', 'app/docs/[slug]/page.tsx')
        await expectStatus('/docs/abc', 404)
      }
    }
  })

  test('updates a tab showing a 404 when a page in a route group is added', async ({ browser }) => {
    await openPage(browser, next, '/grouped')
    await expect(browser.locator('body')).toContainText(notFoundText)

    try {
      await next.patchFile(
        'app/(group)/grouped/page.tsx',
        `export default function Page() { return <p id="added">grouped</p> }`
      )
      await expectStatus('/grouped', 200)
      await next.patchFile(
        'app/(group)/grouped/page.tsx',
        `export default function Page() { return <p id="added" data-rev="2">grouped</p> }`
      )
      await expectTextAfterChange(browser, '#added', 'grouped')
    } finally {
      if (exists('app/(group)')) {
        await next.call('deleteFile', 'app/(group)/grouped/page.tsx')
        await expectStatus('/grouped', 404)
      }
    }
  })

  test('switches a tab between a dynamic route and a more specific page', async ({ browser }) => {
    await openPage(browser, next, '/posts/123')
    await expect(browser.locator('#dynamic').first()).toHaveText('dynamic 123')

    const readHtml = async () => (await fetch(next.url + '/posts/123')).text()

    try {
      // Adding a static page that takes precedence for the URL the tab is
      // showing must switch the tab to it.
      await next.patchFile(
        'app/posts/123/page.tsx',
        `export default function Page() { return <p id="static">static 123</p> }`
      )
      await expect.poll(readHtml, { timeout: 15_000 }).toContain('id="static"')
      await next.patchFile(
        'app/posts/123/page.tsx',
        `export default function Page() { return <p id="static" data-rev="2">static 123</p> }`
      )
      await expectTextAfterChange(browser, '#static', 'static 123')

      // Removing it must switch the tab back to the dynamic route.
      await next.call('deleteFile', 'app/posts/123/page.tsx')
      await expectTextAfterChange(browser, '#dynamic', 'dynamic 123')
    } finally {
      if (exists('app/posts/123')) {
        await next.call('deleteFile', 'app/posts/123/page.tsx')
        await expect(async () => {
          const html = await readHtml()
          expect(html).toContain('id="dynamic"')
          expect(html).not.toContain('id="static"')
        }).toPass({ timeout: 15_000 })
      }
    }
  })
})
