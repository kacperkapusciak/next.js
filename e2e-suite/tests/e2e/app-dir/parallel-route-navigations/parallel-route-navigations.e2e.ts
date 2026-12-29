// Ported from test/e2e/app-dir/parallel-route-navigations/parallel-route-navigations.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../support/live-page.ts'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function stable(action: () => Promise<void>, stableForMS: number = 1000) {
  // Wait for it to reach the initial state.
  await expect(action).toPass({ timeout: 3_000 })

  // Wait for the stableForMS to ensure that it doesn't change.
  for (let i = 0; i < 10; i++) {
    await action()
    await setTimeout(stableForMS / 10)
  }
}

const clientParams =
  '[data-client-file="/[teamID]/@slot/[...catchAll]/page.tsx"][data-client-params]'

// We're skipping this in development because there's no prefetching
// during development.
test.describe('parallel-route-navigations', { skip: isNextDev && 'skipping in dev' }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/parallel-route-navigations/parallel-route-navigations.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render the right parameters on the server', async () => {
    const $ = cheerio.load(await (await fetch(next.url + '/vercel/sub/folder')).text())

    expect({
      client: $(clientParams).data('client-params'),
      server: $(
        '[data-server-file="/[teamID]/@slot/[...catchAll]/page.tsx"][data-server-params]'
      ).data('server-params'),
    }).toEqual({
      client: {
        teamID: 'vercel',
        catchAll: ['sub', 'folder'],
      },
      server: {
        teamID: 'vercel',
        catchAll: ['sub', 'folder'],
      },
    })
  })

  test('should render the right parameters on client navigations', async ({ browser }) => {
    let hadLocked = 0
    let lock: Promise<void> | false = false

    await openPage(browser, next, '/vercel/sub/folder', {
      async beforePageLoad(page) {
        await page.route('**/*', async (route) => {
          if (lock) {
            hadLocked++
            await lock
          }

          await route.continue()
        })
      },
    })

    // Wait for the network idle state, then pause the network requests to the
    // other folder. This will let us inspect the pre-dynamic render navigation
    // state.
    await waitForIdleNetwork()

    let unlock!: () => void
    lock = new Promise((resolve) => {
      unlock = resolve
    })

    // Click the navigation link, and wait for the new page component to load.
    await browser.locator('a[href="/vercel/sub/other-folder"]').first().click({ timeout: 5_000 })

    const readClientParams = async () => {
      const client = browser.locator(clientParams).first()
      await client.waitFor({ timeout: 5_000 })
      return JSON.parse((await client.getAttribute('data-client-params'))!)
    }

    // If it's PPR or Cache Components, we'll see an immediate transition for
    // the client component.
    if (process.env.__NEXT_CACHE_COMPONENTS === 'true') {
      await browser
        .locator('[data-file="/[teamID]/sub/other-folder/page.tsx"]')
        .first()
        .waitFor({ timeout: 10_000 })

      // Now we should look at the dom and see what the parameters are set to.
      expect(await readClientParams()).toEqual({
        teamID: 'vercel',
        catchAll: ['sub', 'other-folder'],
      })
    }

    // Wait for the dynamic RSC request to lock, then unlock that request.
    await stable(async () => {
      // As Client Segment Cache is the default, we should see one dynamic
      // request.
      expect(hadLocked).toBe(1)
    })
    unlock()

    // Now we should look at the dom and see what the parameters are set to and
    // that they remain the same.
    await stable(async () => {
      expect(await readClientParams()).toEqual({
        teamID: 'vercel',
        catchAll: ['sub', 'other-folder'],
      })
    })
  })
})
