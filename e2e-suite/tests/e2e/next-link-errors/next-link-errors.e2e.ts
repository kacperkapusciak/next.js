// Ported from test/e2e/next-link-errors/next-link-errors.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { readText } from '../element-reads.util.ts'
import { expectInlineSnapshot, expectRedbox, overlay } from '../../../support/overlay.ts'

test.describe('next-link', () => {
  const next = createNextApp({
    source: 'test/e2e/next-link-errors/next-link-errors.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('errors on invalid href', async ({ browser }) => {
    await openPage(browser, next, '/invalid-href')

    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Failed prop type: The prop \`href\` expects a \`string\` or \`object\` in \`<Link>\`, but got \`undefined\` instead.
       Open your browser's console to view the Component stack trace.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/invalid-href/page.js (6:10) @ Hello
       > 6 |   return <Link>Hello, Dave!</Link>
           |          ^",
         "stack": [
           "Hello app/invalid-href/page.js (6:10)",
         ],
       }
      `
      )
    }
    // Client errors show "This page couldn\u2019t load"
    expect(await readText(browser, 'body')).toContain('This page couldn\u2019t load')
  })

  test('invalid `prefetch` causes runtime error (dev-only)', async ({ browser }) => {
    await openPage(browser, next, '/invalid-prefetch')

    if (isNextDev) {
      await expectRedbox(
        browser,
        `
       {
         "description": "Failed prop type: The prop \`prefetch\` expects a \`boolean | "auto" | "shell" | "prefetch" | "navigation"\` in \`<Link>\`, but got \`string\` instead.
       Open your browser's console to view the Component stack trace.",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/invalid-prefetch/page.js (7:5) @ Hello
       >  7 |     <Link prefetch="unknown" href="https://nextjs.org/">
            |     ^",
         "stack": [
           "Hello app/invalid-prefetch/page.js (7:5)",
         ],
       }
      `
      )
      // Client errors show "This page couldn\u2019t load"
      expect(await readText(browser, 'body')).toContain('This page couldn\u2019t load')
    } else {
      await expectInlineSnapshot(
        await readText(browser, 'body'),
        `"Link with unknown \`prefetch\` renders in prod."`
      )
    }
  })

  // Prop validation only runs in dev, so this can't fail in production.
  test(
    'accepts the `prefetch` values that name a stage (dev-only)',
    { skip: forceGate('dev') },
    async ({ browser }) => {
      await openPage(browser, next, '/valid-prefetch')

      await overlay(browser).waitForNoRedbox()
      expect(await readText(browser, 'body')).toContain('Link with `prefetch="navigation"`')
    }
  )
})
