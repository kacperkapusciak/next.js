// Ported from test/e2e/app-dir/empty-generate-static-params/empty-generate-static-params.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, expectRedbox } from '../../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('empty-generate-static-params', () => {
  function errorBlock(cliOutput: string) {
    return cliOutput.slice(
      cliOutput.indexOf('When using Cache Components'),
      cliOutput.indexOf('Build error occurred')
    )
  }

  if (isNextDev) {
    const next = createNextApp({
      source: 'test/e2e/app-dir/empty-generate-static-params/empty-generate-static-params.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('points the redbox at a literal empty array', async ({ browser }) => {
      await openPage(browser, next, '/foo')
      await expectRedbox(
        browser,
        `
       {
         "description": "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

       Learn more: https://nextjs.org/docs/messages/empty-generate-static-params",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/[slug]/page.tsx (10:10) @ generateStaticParams
       > 10 |   return []
            |          ^",
         "stack": [
           "generateStaticParams app/[slug]/page.tsx (10:10)",
         ],
       }
      `
      )
    })

    test('points the redbox at the declaration for a computed empty array', async ({ browser }) => {
      await openPage(browser, next, '/computed/foo')
      await expectRedbox(
        browser,
        `
       {
         "description": "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

       Learn more: https://nextjs.org/docs/messages/empty-generate-static-params",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "app/computed/[slug]/page.tsx (9:8) @ generateStaticParams
       >  9 | export async function generateStaticParams() {
            |        ^",
         "stack": [
           "generateStaticParams app/computed/[slug]/page.tsx (9:8)",
         ],
       }
      `
      )
    })
  } else {
    // The Turbopack deploy snapshot matches Vercel's build logs, which omit
    // leading indentation. Other hosts format their build logs differently.
    test.describe('literal empty array', { skip: forceGate('!deploy || vercel') }, () => {
      const next = createNextApp({
        source:
          'test/e2e/app-dir/empty-generate-static-params/empty-generate-static-params.test.ts',
        setup: {
          skipStart: true,
          // Isolate this route's diagnostic and preserve its source code frame.
          buildArgs: ['--debug-prerender', '--debug-build-paths', 'app/[slug]/page.tsx'],
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('points the literal empty array build error at the array', async () => {
        const error = await next.call('start').then(
          () => undefined,
          (reason: unknown) => reason
        )
        expect(error instanceof Error).toBe(true)
        const block = errorBlock(await next.get<string>('cliOutput'))
        if (isTurbopack && isNextDeploy) {
          // Vercel build logs omit leading indentation from stack and code frames.
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
           at generateStaticParams (app/[slug]/page.tsx:10:10)
           8 |
           9 | export async function generateStaticParams() {
           > 10 |   return []
           |          ^
           11 | }
           12 |

           > "
          `
          )
        } else if (isNextDeploy) {
          // Vercel build logs omit leading indentation from stack and code frames.
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
           at generateStaticParams (webpack:///app/[slug]/page.tsx:10:10)
           8 |
           9 | export async function generateStaticParams() {
           > 10 |   return []
           |          ^
           11 | }
           12 |

           > "
          `
          )
        } else if (isTurbopack) {
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
               at generateStaticParams (app/[slug]/page.tsx:10:10)
              8 |
              9 | export async function generateStaticParams() {
           > 10 |   return []
                |          ^
             11 | }
             12 |

           > "
          `
          )
        } else {
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
               at generateStaticParams (webpack:///app/[slug]/page.tsx:10:10)
              8 |
              9 | export async function generateStaticParams() {
           > 10 |   return []
                |          ^
             11 | }
             12 |

           > "
          `
          )
        }
      })
    })

    // The Turbopack deploy snapshot matches Vercel's build logs, which omit
    // leading indentation. Other hosts format their build logs differently.
    test.describe('computed empty array', { skip: forceGate('!deploy || vercel') }, () => {
      const next = createNextApp({
        source:
          'test/e2e/app-dir/empty-generate-static-params/empty-generate-static-params.test.ts',
        setup: {
          skipStart: true,
          // Isolate this route's diagnostic and preserve its source code frame.
          buildArgs: ['--debug-prerender', '--debug-build-paths', 'app/computed/[slug]/page.tsx'],
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('points the computed empty array build error at the declaration', async () => {
        const error = await next.call('start').then(
          () => undefined,
          (reason: unknown) => reason
        )
        expect(error instanceof Error).toBe(true)
        const block = errorBlock(await next.get<string>('cliOutput'))
        if (isTurbopack && isNextDeploy) {
          // Vercel build logs omit leading indentation from stack and code frames.
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
           at generateStaticParams (app/computed/[slug]/page.tsx:9:8)
           7 | }
           8 |
           >  9 | export async function generateStaticParams() {
           |        ^
           10 |   // Empty at runtime but not statically analyzable, so it falls back to the
           11 |   // factory stack anchored at the declaration.
           12 |   const items: string[] = []

           > "
          `
          )
        } else if (isNextDeploy) {
          // Vercel build logs omit leading indentation from stack and code frames.
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
           at generateStaticParams (webpack:///app/computed/[slug]/page.tsx:9:8)
           7 | }
           8 |
           >  9 | export async function generateStaticParams() {
           |        ^
           10 |   // Empty at runtime but not statically analyzable, so it falls back to the
           11 |   // factory stack anchored at the declaration.
           12 |   const items: string[] = []

           > "
          `
          )
        } else if (isTurbopack) {
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
               at generateStaticParams (app/computed/[slug]/page.tsx:9:8)
              7 | }
              8 |
           >  9 | export async function generateStaticParams() {
                |        ^
             10 |   // Empty at runtime but not statically analyzable, so it falls back to the
             11 |   // factory stack anchored at the declaration.
             12 |   const items: string[] = []

           > "
          `
          )
        } else {
          await expectInlineSnapshot(
            block,
            `
           "When using Cache Components, all \`generateStaticParams\` functions must return at least one result. This is to ensure that we can perform build-time validation that there is no other dynamic accesses that would cause a runtime error.

           Learn more: https://nextjs.org/docs/messages/empty-generate-static-params
               at generateStaticParams (webpack:///app/computed/[slug]/page.tsx:9:8)
              7 | }
              8 |
           >  9 | export async function generateStaticParams() {
                |        ^
             10 |   // Empty at runtime but not statically analyzable, so it falls back to the
             11 |   // factory stack anchored at the declaration.
             12 |   const items: string[] = []

           > "
          `
          )
        }
      })
    })
  }
})
