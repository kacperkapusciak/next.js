// Ported from test/e2e/app-dir/next-after-pages/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

/** `readCliLogs()` from the source's `utils/log.js`. */
const readCliLogs = (output: string): unknown[] =>
  output.split('\n').flatMap((line) => {
    const match = line.match(/^<test-log>(?<value>.+?)<\/test-log>$/)
    return match ? [JSON.parse(match.groups!.value)] : []
  })

test.describe(
  'after() - pages',
  { skip: !isNextDev && 'using after is a compile-time error in build mode' },
  () => {
    const next = createNextApp({ source: 'test/e2e/app-dir/next-after-pages/index.test.ts' })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    let currentCliOutputIndex = 0
    test.beforeEach(async () => {
      currentCliOutputIndex = (await next.get<string>('cliOutput')).length
    })

    const getLogs = async () =>
      readCliLogs((await next.get<string>('cliOutput')).slice(currentCliOutputIndex))

    test('runs in middleware', async () => {
      const requestId = `${Date.now()}`
      const res = await fetch(
        `${next.url}/middleware/redirect-source?requestId=${requestId}`,
        {
          redirect: 'follow',
          headers: {
            cookie: 'testCookie=testValue',
          },
        }
      )

      expect(res.status).toBe(200)
      await expect.poll(getLogs, { timeout: 3_000 }).toContain({
        source: '[middleware] /middleware/redirect-source',
        requestId,
        cookies: { testCookie: 'testValue' },
      })
    })

    test.describe('invalid usages', () => {
      test.describe('errors at compile time when used in pages dir', () => {
        test.each([
          {
            title: 'errors when used in getServerSideProps',
            path: '/pages-dir/invalid-in-gssp',
          },
          {
            title: 'errors when used in getStaticProps',
            path: '/pages-dir/123/invalid-in-gsp',
          },
          {
            title: 'errors when used in within a page component',
            path: '/pages-dir/invalid-in-page',
          },
        ])('$title', async ({ path }, { browser }) => {
          await openPage(browser, next, path)

          await overlay(browser).waitForRedbox()
          expect(await overlay(browser).getRedboxSource()).toMatch(
            /You're importing a module that depends on "?after"?\. This API is only available in Server Components in the App Router, but you are using it in the Pages Router\./
          )
          expect(await getLogs()).toHaveLength(0)
        })
      })
    })
  }
)
