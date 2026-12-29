// Ported from test/development/acceptance-app/ReactRefreshRegression.errors.test.ts
import { test } from '@e2e-dev/web'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox, expectInlineSnapshot } from '../../../support/overlay.ts'

test.describe('ReactRefreshRegression app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/ReactRefreshRegression.errors.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      dependencies: {
        'styled-components': '6.1.16',
        '@next/mdx': 'workspace:*',
        '@mdx-js/loader': '2.2.1',
        '@mdx-js/react': '2.2.1',
      },
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // https://github.com/vercel/next.js/issues/11504
  test('shows an overlay for anonymous function server-side error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch('app/page.js', `export default function () { throw new Error('boom'); }`)

    await session.waitForRedbox()

    const source = await session.getRedboxSource()
    await expectInlineSnapshot(
      source!.split(/\r?\n/g).slice(2).join('\n').replace(/^\n+/, ''),
      `
      "> 1 | export default function () { throw new Error('boom'); }
          |                                    ^"
    `
    )
  })

  test('shows an overlay for server-side error in server component', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'app/page.js',
      `export default function Page() { throw new Error('boom'); }`
    )

    await session.waitForRedbox()

    const source = await session.getRedboxSource()
    await expectInlineSnapshot(
      source!.split(/\r?\n/g).slice(2).join('\n').replace(/^\n+/, ''),
      `
      "> 1 | export default function Page() { throw new Error('boom'); }
          |                                        ^"
    `
    )
  })

  test('shows an overlay for server-side error in client component', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'app/page.js',
      outdent`
        'use client'
        export default function Page() { throw new Error('boom'); }
      `
    )

    await session.waitForRedbox()

    const source = await session.getRedboxSource()
    await expectInlineSnapshot(
      source!.split(/\r?\n/g).slice(2).join('\n').replace(/^\n+/, ''),
      `
        "  1 | 'use client'
        > 2 | export default function Page() { throw new Error('boom'); }
            |                                        ^"
      `
    )
  })
})
