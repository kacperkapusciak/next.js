// Ported from test/e2e/app-dir/next-after-app-deploy/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const runtimes = ['nodejs', 'edge']

const WAIT_BEFORE_REVALIDATING = 1000
const REVALIDATION_SETTLE_TIMEOUT = 15_000
const REVALIDATION_POLL_INTERVAL = 1000
const REVALIDATION_RETRY_DURATION = WAIT_BEFORE_REVALIDATING + REVALIDATION_SETTLE_TIMEOUT

// If we want to verify that `after()` ran its callback,
// we need it to perform some kind of side effect (because it can't affect the response).
// In other tests, we often use logs for this, but we don't have access to those in deploy tests.
// So instead this test relies on calling `revalidatePath` inside `after`
// to revalidate an ISR page '/timestamp/key/[key]', and then checking if the timestamp changed --
// if it did, we successfully ran the callback (and performed a side effect).

const skip = isNextDev && "relies on revalidating a static page, so it can't work in dev mode"

for (const runtimeValue of runtimes) {
  test.describe(`after() in ${runtimeValue} runtime`, { skip }, () => {
    const next = createNextApp({
      source: 'test/e2e/app-dir/next-after-app-deploy/index.test.ts',
      setup: {
        env: { WAIT_BEFORE_REVALIDATING: WAIT_BEFORE_REVALIDATING + '' },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const pathPrefix = '/' + runtimeValue

    type PageInfo = {
      key: string
      timestamp: number
    }

    const render = async (path: string) => (await fetch(next.url + path)).text()

    const getTimestampPageData = async (path: string): Promise<PageInfo> => {
      const fullPath = `/timestamp/key/${encodeURIComponent(path)}`
      const $ = cheerio.load(await render(fullPath))
      const dataStr = $('#page-info').text()
      if (!dataStr) {
        throw new Error(`No page data found for path '${fullPath}'`)
      }
      return JSON.parse(dataStr) as PageInfo
    }

    const getInitialTimestampPageData = async (path: string) => {
      // FIXME: this seems like a bug in PPR --
      // despite the page being static, the first two requests both cause a render
      // and only the second one gets cached and re-used.
      // we work around it by doing a dummy request to get that first "uncached" request out of the way.
      if (process.env.__NEXT_CACHE_COMPONENTS) {
        await getTimestampPageData(path)
      }

      // A previous test attempt may leave an ISR revalidation in progress. Wait
      // for two consecutive reads to agree before using the timestamp as the
      // baseline for this attempt.
      let settled: PageInfo | undefined
      await expect(async () => {
        const data = await getTimestampPageData(path)
        expect(data).toEqual(await getTimestampPageData(path))
        settled = data
      }, 'wait for timestamp page cache to settle').toPass({
        timeout: REVALIDATION_SETTLE_TIMEOUT,
        intervals: [REVALIDATION_POLL_INTERVAL],
      })
      return settled!
    }

    const expectTimestampAfter = (path: string, dataBefore: PageInfo) =>
      expect
        .poll(async () => (await getTimestampPageData(path)).timestamp, {
          timeout: REVALIDATION_RETRY_DURATION,
          intervals: [REVALIDATION_POLL_INTERVAL],
          message: 'check if timestamp page updated',
        })
        .toBeGreaterThan(dataBefore.timestamp)

    test('triggers revalidate from a page', async () => {
      const path = pathPrefix + '/dynamic-page'
      const dataBefore = await getInitialTimestampPageData(path)

      await render(path) // trigger revalidate

      await expectTimestampAfter(path, dataBefore)
    })

    test('triggers revalidate from a server action', async ({ browser }) => {
      const path = pathPrefix + '/server-action'
      const dataBefore = await getInitialTimestampPageData(path)

      await openPage(browser, next, path)
      await browser.locator('button[type="submit"]').click() // trigger revalidate

      await expectTimestampAfter(path, dataBefore)
    })

    test('triggers revalidate from a route handler', async () => {
      const path = pathPrefix + '/route'
      const dataBefore = await getInitialTimestampPageData(path)

      await render(path) // trigger revalidate

      await expectTimestampAfter(path, dataBefore)
    })

    test('triggers revalidate from middleware', async () => {
      const path = pathPrefix + '/middleware'
      const dataBefore = await getInitialTimestampPageData(path)

      await render(path) // trigger revalidate

      await expectTimestampAfter(path, dataBefore)
    })
  })
}
