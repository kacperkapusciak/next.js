// Ported from test/development/report-system-env-var-inlining/report-system-env-var-inlining.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../support/overlay.ts'

test.describe(
  'report-system-env-var-inlining',
  { skip: !isTurbopack && 'Only implemented in Turbopack' },
  () => {
    const next = createNextApp({
      source:
        'test/development/report-system-env-var-inlining/report-system-env-var-inlining.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should report when inlining system env vars', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForRedbox()

      const error = await overlay(browser).getRedboxSource()
      await expectInlineSnapshot(
        error,
        `
       "./app/foo.tsx (2:14)
       Error: TP1202 The commit hash is being inlined.
         1 | export function Foo() {
       > 2 |   return <p>{process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA}</p>
           |              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
         3 | }
         4 |

       This variable changes frequently, causing slower deploy times and worse browser client-side caching. Consider using \`process.env.NEXT_DEPLOYMENT_ID\` to identify a deployment. Alternatively, use \`process.env.VERCEL_GIT_COMMIT_SHA\` in server side code and for browser code, remove it.

       Import trace:
         Server Component:
           ./app/foo.tsx
           ./app/page.tsx"
      `
      )
    })
  }
)
