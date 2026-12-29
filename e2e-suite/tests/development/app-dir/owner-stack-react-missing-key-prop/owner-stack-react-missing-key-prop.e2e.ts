// Ported from test/development/app-dir/owner-stack-react-missing-key-prop/owner-stack-react-missing-key-prop.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

test.describe('app-dir - owner-stack-react-missing-key-prop', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/owner-stack-react-missing-key-prop/owner-stack-react-missing-key-prop.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should catch invalid element from on rsc component', async ({ browser }) => {
    await openPage(browser, next, '/rsc')
    await overlay(browser).openRedbox()

    const stackFramesContent = await overlay(browser).getRedboxCallStack()
    const source = await overlay(browser).getRedboxSource()

    if (isTurbopack) {
      await expectInlineSnapshot(
        stackFramesContent,
        `
       [
         "span <anonymous>",
         "<anonymous> app/rsc/page.tsx (7:9)",
         "Array.map <anonymous>",
         "Page app/rsc/page.tsx (6:13)",
       ]
      `
      )
      await expectInlineSnapshot(
        source,
        `
         "app/rsc/page.tsx (7:9) @ <anonymous>

            5 |     <div>
            6 |       {list.map((item, index) => (
         >  7 |         <span>{item}</span>
              |         ^
            8 |       ))}
            9 |     </div>
           10 |   )"
        `
      )
    } else {
      await expectInlineSnapshot(
        stackFramesContent,
        `
       [
         "span <anonymous>",
         "eval app/rsc/page.tsx (7:9)",
         "Array.map <anonymous>",
         "Page app/rsc/page.tsx (6:13)",
       ]
      `
      )
      await expectInlineSnapshot(
        source,
        `
          "app/rsc/page.tsx (7:9) @ eval

             5 |     <div>
             6 |       {list.map((item, index) => (
          >  7 |         <span>{item}</span>
               |         ^
             8 |       ))}
             9 |     </div>
            10 |   )"
        `
      )
    }
  })

  test('should catch invalid element from on ssr client component', async ({ browser }) => {
    await openPage(browser, next, '/ssr')
    await overlay(browser).openRedbox()

    const stackFramesContent = await overlay(browser).getRedboxCallStack()
    const source = await overlay(browser).getRedboxSource()
    if (isTurbopack) {
      await expectInlineSnapshot(
        stackFramesContent,
        `
       [
         "p <anonymous>",
         "<unknown> app/ssr/page.tsx (9:9)",
         "Array.map <anonymous>",
         "Page app/ssr/page.tsx (8:13)",
       ]
      `
      )
      await expectInlineSnapshot(
        source,
        `
          "app/ssr/page.tsx (9:9) @ <unknown>

             7 |     <div>
             8 |       {list.map((item, index) => (
          >  9 |         <p>{item}</p>
               |         ^
            10 |       ))}
            11 |     </div>
            12 |   )"
        `
      )
    } else {
      await expectInlineSnapshot(
        stackFramesContent,
        `
       [
         "p <anonymous>",
         "eval app/ssr/page.tsx (9:9)",
         "Array.map <anonymous>",
         "Page app/ssr/page.tsx (8:13)",
       ]
      `
      )
      await expectInlineSnapshot(
        source,
        `
          "app/ssr/page.tsx (9:9) @ eval

             7 |     <div>
             8 |       {list.map((item, index) => (
          >  9 |         <p>{item}</p>
               |         ^
            10 |       ))}
            11 |     </div>
            12 |   )"
        `
      )
    }
  })
})
