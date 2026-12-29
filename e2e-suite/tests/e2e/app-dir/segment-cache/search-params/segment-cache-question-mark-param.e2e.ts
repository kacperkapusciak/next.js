// Ported from test/e2e/app-dir/segment-cache/search-params/segment-cache-question-mark-param.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../../support/gate.ts'
import { createNextApp, fileRef } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectText, readText } from '../element-text.util.ts'

// `[?]` is a valid param name, so a vary path node whose id is `?` must not
// be taken for the search params entry. The `[?]` route is written at
// runtime rather than checked in: git refuses a path containing `?` on
// Windows, and webpack's `next build` rejects the emitted filename as a
// query string, so the fixture is turbopack-only.
test.describe(
  'segment cache (param named "?")',
  { skip: forceGate('turbopack && !deploy') },
  () => {
    const next = createNextApp({
      source:
        'test/e2e/app-dir/segment-cache/search-params/segment-cache-question-mark-param.test.ts',
      setup: {
        files: {
          'app/layout.tsx': fileRef('app/layout.tsx'),
          'next.config.js': fileRef('next.config.js'),
          'app/[?]/layout.tsx': `
        export default function QuestionMarkLayout({
          children,
        }: {
          children: React.ReactNode
        }) {
          return (
            <div>
              <p>Layout under [?]</p>
              {children}
            </div>
          )
        }
      `,
          'app/[?]/page.tsx': `
        import Link from 'next/link'
        import { Suspense } from 'react'

        async function Param({ params }: { params: Promise<{ '?': string }> }) {
          const { '?': value } = await params
          return <div id="question-mark-param">Param: {value}</div>
        }

        export default async function QuestionMarkPage({
          params,
        }: {
          params: Promise<{ '?': string }>
        }) {
          return (
            <>
              <Suspense fallback="Loading...">
                <Param params={params} />
              </Suspense>
              <Link id="link-param-a" href="/param-a">
                param-a
              </Link>
              <Link id="link-param-b" href="/param-b">
                param-b
              </Link>
            </>
          )
        }
      `,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    // The layout matters: the page's vary path derives from the layout's, which
    // ends at the `?` param node.
    test('keys segments under a param literally named "?" by its value', async ({ browser }) => {
      await openPage(browser, next, '/param-a')
      await expectText(browser, '#question-mark-param', 'Param: param-a')

      await browser.locator('#link-param-b').click()
      await expect(async () => {
        expect(await readText(browser, '#question-mark-param')).toBe('Param: param-b')
        expect(await browser.url()).toMatch(/\/param-b$/)
      }).toPass({ timeout: 3_000 })

      await browser.locator('#link-param-a').first().click()
      await expect(async () => {
        expect(await readText(browser, '#question-mark-param')).toBe('Param: param-a')
      }).toPass({ timeout: 3_000 })
    })
  }
)
