// Ported from test/e2e/legacy-link-behavior/validations.console.test.ts,
// test/e2e/legacy-link-wrapped-link.ts and test/e2e/legacy-link-console-utils.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import {
  createNextApp,
  isNextDev,
  isTurbopack,
  type NextApp,
  type NextAppOptions,
} from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import {
  expectCollapsedRedbox,
  expectInlineSnapshot,
  expectRedbox,
  loadRepoHelper,
  overlay,
} from '../../../support/overlay.ts'

const { getDeterministicOutput } = await loadRepoHelper<
  typeof import('../../../../test/e2e/app-dir/cache-components-errors/utils.ts')
>('test/e2e/app-dir/cache-components-errors/utils.ts')

function getContentBetween({
  input,
  startContent,
  endContent,
}: {
  input: string
  startContent?: string
  endContent?: string
}): string {
  const lines = input.split('\n')

  const startIdx = startContent ? lines.findIndex((line) => line.includes(startContent)) : -1

  const endIdx = endContent ? lines.findIndex((line) => line.includes(endContent)) : -1

  if (startContent && startIdx < 0) return ''
  if (endContent && endIdx >= 0 && endIdx <= startIdx) return ''

  const sliceStart = startIdx >= 0 ? startIdx + 1 : 0
  const sliceEnd = endIdx > sliceStart ? endIdx : undefined

  return lines.slice(sliceStart, sliceEnd).join('\n')
}

/** `setupConsole()`: the CLI output since the test started. */
function setupConsole(options: NextAppOptions): {
  next: NextApp
  newConsoleOutput: () => Promise<string>
} {
  const next = createNextApp(options)
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let previousOutputIndex = 0
  test.beforeEach(async () => {
    previousOutputIndex = (await next.get<string>('cliOutput')).length
  })

  const newConsoleOutput = async () =>
    (await next.get<string>('cliOutput')).slice(previousOutputIndex)

  return { next, newConsoleOutput }
}

function registerWrappedLinkTests(next: NextApp, newConsoleOutput: () => Promise<string>) {
  test.describe('Rendering a Client Component that renders <Link>', () => {
    test('does not warn if the child is a synchronous server component', async ({ browser }) => {
      await openPage(browser, next, '/validations/rsc-that-renders-client/synchronous')

      if (isNextDev) {
        await overlay(browser).waitForNoRedbox()
      } else {
        expect(await newConsoleOutput()).toEqual('')
      }
    })

    test('throws an error if the child is an asynchronous server component', async ({
      browser,
    }) => {
      await openPage(browser, next, '/validations/rsc-that-renders-client/asynchronous')

      if (isNextDev) {
        await expectRedbox(
          browser,
          `
           {
             "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
             "environmentLabel": null,
             "label": "Runtime Error",
             "source": "app/validations/rsc-that-renders-client/client-link.tsx (7:10) @ ClientLink
           > 7 |   return <Link legacyBehavior passHref {...props} />
               |          ^",
             "stack": [
               "ClientLink app/validations/rsc-that-renders-client/client-link.tsx (7:10)",
               "Page app/validations/rsc-that-renders-client/asynchronous/page.tsx (7:7)",
             ],
           }
          `
        )
      } else {
        const output = getContentBetween({
          input: await newConsoleOutput(),
          endContent: '   at',
        })

        await expectInlineSnapshot(
          output,
          `"⨯ Error: \`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag."`
        )
      }
    })

    test.describe('does not warn or throw if you pass a client component', () => {
      test('with no prefetch config', async ({ browser }) => {
        await openPage(browser, next, '/validations/rsc-that-renders-client/client/default')
        if (isNextDev) {
          // FIXME(NAR-876): false positive due to debug info blocking the child
          // await waitForNoRedbox(browser)

          await expectRedbox(
            browser,
            `
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-client/client-link.tsx (7:10) @ ClientLink
             > 7 |   return <Link legacyBehavior passHref {...props} />
                 |          ^",
               "stack": [
                 "ClientLink app/validations/rsc-that-renders-client/client-link.tsx (7:10)",
                 "Page app/validations/rsc-that-renders-client/client/default/page.tsx (7:7)",
               ],
             }
            `
          )
        } else {
          expect(await newConsoleOutput()).toEqual('')
        }
      })

      test('with runtime prefetch', async ({ browser }) => {
        await openPage(browser, next, '/validations/rsc-that-renders-client/client/runtime')

        if (isNextDev) {
          // FIXME(NAR-876): false positive due to debug info blocking the child
          // await waitForNoRedbox(browser)

          await expectRedbox(
            browser,
            `
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-client/client-link.tsx (7:10) @ ClientLink
             > 7 |   return <Link legacyBehavior passHref {...props} />
                 |          ^",
               "stack": [
                 "ClientLink app/validations/rsc-that-renders-client/client-link.tsx (7:10)",
                 "Page app/validations/rsc-that-renders-client/client/runtime/page.tsx (9:7)",
               ],
             }
            `
          )
        } else {
          expect(await newConsoleOutput()).toEqual('')
        }
      })

      test('in dynamic code', async ({ browser }) => {
        await openPage(browser, next, '/validations/rsc-that-renders-client/client/dynamic')
        if (isNextDev) {
          await overlay(browser).waitForNoRedbox()
        } else {
          expect(await newConsoleOutput()).toEqual('')
        }
      })
    })

    test.describe('does not warn or throw if you pass a server component into a client component', () => {
      test('with no prefetch config', async ({ browser }) => {
        await openPage(
          browser,
          next,
          '/validations/rsc-that-renders-client/client-with-rsc-child/default'
        )

        if (isNextDev) {
          // FIXME(NAR-876): false positive due to debug info blocking the child
          // await waitForNoRedbox(browser)

          await expectRedbox(
            browser,
            `
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-client/client-link.tsx (7:10) @ ClientLink
             > 7 |   return <Link legacyBehavior passHref {...props} />
                 |          ^",
               "stack": [
                 "ClientLink app/validations/rsc-that-renders-client/client-link.tsx (7:10)",
                 "Page app/validations/rsc-that-renders-client/client-with-rsc-child/default/page.tsx (7:7)",
               ],
             }
            `
          )
        } else {
          expect(await newConsoleOutput()).toEqual('')
        }
      })

      test('with runtime prefetch', async ({ browser }) => {
        await openPage(
          browser,
          next,
          '/validations/rsc-that-renders-client/client-with-rsc-child/runtime'
        )

        if (isNextDev) {
          // FIXME(NAR-876): false positive due to debug info blocking the child
          // await waitForNoRedbox(browser)

          await expectRedbox(
            browser,
            `
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-client/client-link.tsx (7:10) @ ClientLink
             > 7 |   return <Link legacyBehavior passHref {...props} />
                 |          ^",
               "stack": [
                 "ClientLink app/validations/rsc-that-renders-client/client-link.tsx (7:10)",
                 "Page app/validations/rsc-that-renders-client/client-with-rsc-child/runtime/page.tsx (9:7)",
               ],
             }
            `
          )
        } else {
          expect(await newConsoleOutput()).toEqual('')
        }
      })

      test('in dynamic code', async ({ browser }) => {
        await openPage(
          browser,
          next,
          '/validations/rsc-that-renders-client/client-with-rsc-child/dynamic'
        )

        if (isNextDev) {
          await overlay(browser).waitForNoRedbox()
        } else {
          expect(await newConsoleOutput()).toEqual('')
        }
      })
    })
  })
}

/** The body of `validations.wrapped-link.test.ts`. */
export function registerWrappedLinkValidations(options: NextAppOptions) {
  test.describe(
    'Validations for <Link legacyBehavior>',
    { skip: forceGate('dev && webpack') },
    () => {
      const { next, newConsoleOutput } = setupConsole(options)
      test.describe('When rendering from a Server Component', () => {
        registerWrappedLinkTests(next, newConsoleOutput)
      })
    }
  )
}

/** The body of `validations.console.test.ts`. */
export function registerConsoleValidations(options: NextAppOptions) {
  const partialPrefetching = !!(
    options.hostEnv?.__NEXT_PARTIAL_PREFETCHING ?? process.env.__NEXT_PARTIAL_PREFETCHING
  )

  // TODO(deploy-test-completion): Re-enable this suite in deploy mode.
  // It likely asserts local CLI or runtime output that deploy tests do not expose.
  test.describe('Validations for <Link legacyBehavior>', { skip: forceGate('!deploy') }, () => {
    const { next, newConsoleOutput } = setupConsole(options)

    test.describe('When rendering from a Server Component', () => {
      test.describe('Rendering <Link> directly', () => {
        test('warns if the child is a synchronous server component', async ({ browser }) => {
          await openPage(browser, next, '/validations/rsc-that-renders-link/synchronous')

          if (isNextDev) {
            await expectCollapsedRedbox(
              browser,
              `
           [
             {
               "description": "Using a Server Component as a direct child of \`<Link legacyBehavior>\` is not supported. If you need legacyBehavior, wrap your Server Component in a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": "Prerender",
               "label": "Console Error",
               "source": "app/validations/rsc-that-renders-link/synchronous/page.tsx (7:7) @ Page
           >  7 |       <Link href="/about" legacyBehavior>
                |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/synchronous/page.tsx (7:7)",
               ],
             },
             {
               "description": "\`legacyBehavior\` is deprecated and will be removed in a future release. A codemod is available to upgrade your components:

           npx @next/codemod@latest new-link .

           Learn more: https://nextjs.org/docs/app/building-your-application/upgrading/codemods#remove-a-tags-from-link-components",
               "environmentLabel": null,
               "label": "Console Error",
               "source": "app/validations/rsc-that-renders-link/synchronous/page.tsx (7:7) @ Page
           >  7 |       <Link href="/about" legacyBehavior>
                |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/synchronous/page.tsx (7:7)",
               ],
             },
           ]
          `
            )
          } else {
            if (partialPrefetching) {
              // In Partial Prefetching, we do a second render to produce the embedded
              // runtime prefetch stream, which results in a second log.
              await expectInlineSnapshot(
                getDeterministicOutput(await newConsoleOutput(), { isMinified: true }),
                `
             "Using a Server Component as a direct child of \`<Link legacyBehavior>\` is not supported. If you need legacyBehavior, wrap your Server Component in a Client Component that renders the Link's \`<a>\` tag.
             Using a Server Component as a direct child of \`<Link legacyBehavior>\` is not supported. If you need legacyBehavior, wrap your Server Component in a Client Component that renders the Link's \`<a>\` tag."
            `
              )
            } else {
              await expectInlineSnapshot(
                getDeterministicOutput(await newConsoleOutput(), { isMinified: true }),
                `"Using a Server Component as a direct child of \`<Link legacyBehavior>\` is not supported. If you need legacyBehavior, wrap your Server Component in a Client Component that renders the Link's \`<a>\` tag."`
              )
            }
          }
        })

        test('warns and throws an error if the child is an asynchronous server component', async ({
          browser,
        }) => {
          await openPage(browser, next, '/validations/rsc-that-renders-link/asynchronous')

          if (isNextDev) {
            await expectRedbox(
              browser,
              `
           [
             {
               "description": "Using a Server Component as a direct child of \`<Link legacyBehavior>\` is not supported. If you need legacyBehavior, wrap your Server Component in a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": "Prerender",
               "label": "Console Error",
               "source": "app/validations/rsc-that-renders-link/asynchronous/page.tsx (7:7) @ Page
           >  7 |       <Link href="/about" legacyBehavior>
                |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/asynchronous/page.tsx (7:7)",
               ],
             },
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-link/asynchronous/page.tsx (7:7) @ Page
           >  7 |       <Link href="/about" legacyBehavior>
                |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/asynchronous/page.tsx (7:7)",
               ],
             },
           ]
          `
            )
          } else {
            const output = getContentBetween({
              input: await newConsoleOutput(),
              endContent: '   at',
            })

            await expectInlineSnapshot(
              output,
              `
           "Using a Server Component as a direct child of \`<Link legacyBehavior>\` is not supported. If you need legacyBehavior, wrap your Server Component in a Client Component that renders the Link's \`<a>\` tag.
           ⨯ Error: \`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag."
          `
            )
          }
        })

        test.describe('does not warn or throw if you pass a client component', () => {
          test('with no prefetch config', async ({ browser }) => {
            await openPage(browser, next, '/validations/rsc-that-renders-link/client/default')
            if (isNextDev) {
              // FIXME(NAR-876): false positive due to debug info blocking the child
              // await waitForNoRedbox(browser)

              await expectRedbox(
                browser,
                `
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-link/client/default/page.tsx (7:7) @ Page
             >  7 |       <Link href="/about" legacyBehavior passHref>
                  |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/client/default/page.tsx (7:7)",
               ],
             }
            `
              )
            } else {
              expect(await newConsoleOutput()).toEqual('')
            }
          })

          test('with runtime prefetch', async ({ browser }) => {
            await openPage(browser, next, '/validations/rsc-that-renders-link/client/runtime')

            if (isNextDev) {
              // FIXME(NAR-876): false positive due to debug info blocking the child
              // await waitForNoRedbox(browser)

              await expectRedbox(
                browser,
                `
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-link/client/runtime/page.tsx (9:7) @ Page
             >  9 |       <Link href="/about" legacyBehavior passHref>
                  |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/client/runtime/page.tsx (9:7)",
               ],
             }
            `
              )
            } else {
              expect(await newConsoleOutput()).toEqual('')
            }
          })

          test('in dynamic code', async ({ browser }) => {
            await openPage(browser, next, '/validations/rsc-that-renders-link/client/dynamic')
            if (isNextDev) {
              await overlay(browser).waitForNoRedbox()
            } else {
              expect(await newConsoleOutput()).toEqual('')
            }
          })
        })

        test('does not warn or throw if you pass a server component into a client component', async ({
          browser,
        }) => {
          await openPage(browser, next, '/validations/rsc-that-renders-link/client-with-rsc-child')

          if (isNextDev) {
            await overlay(browser).waitForNoRedbox()
          } else {
            expect(await newConsoleOutput()).toEqual('')
          }
        })

        test('warns if the child is a lazy component', async ({ browser }) => {
          await openPage(browser, next, '/validations/rsc-that-renders-link/lazy')

          if (isNextDev) {
            await expectRedbox(
              browser,
              `
           [
             {
               "description": "Using a Lazy Component as a direct child of \`<Link legacyBehavior>\` from a Server Component is not supported. If you need legacyBehavior, wrap your Lazy Component in a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": "Prerender",
               "label": "Console Error",
               "source": "app/validations/rsc-that-renders-link/lazy/page.tsx (9:7) @ Page
           >  9 |       <Link href="/about" legacyBehavior passHref>
                |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/lazy/page.tsx (9:7)",
               ],
             },
             {
               "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
               "environmentLabel": null,
               "label": "Runtime Error",
               "source": "app/validations/rsc-that-renders-link/lazy/page.tsx (9:7) @ Page
           >  9 |       <Link href="/about" legacyBehavior passHref>
                |       ^",
               "stack": [
                 "Page app/validations/rsc-that-renders-link/lazy/page.tsx (9:7)",
               ],
             },
           ]
          `
            )
          } else {
            const output = getContentBetween({
              input: await newConsoleOutput(),
              endContent: '   at',
            })
            await expectInlineSnapshot(
              output,
              `
           "Using a Lazy Component as a direct child of \`<Link legacyBehavior>\` from a Server Component is not supported. If you need legacyBehavior, wrap your Lazy Component in a Client Component that renders the Link's \`<a>\` tag.
           ⨯ Error: \`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag."
          `
            )
          }
        })
      })

      // Webpack dev runs the wrapped-link cases in a separate worker.
      if (!isNextDev || isTurbopack || process.env.NEXT_RSPACK) {
        registerWrappedLinkTests(next, newConsoleOutput)
      }
    })

    test.describe('When rendering from a Client Component', () => {
      test('errors if there are no children', async ({ browser }) => {
        await openPage(browser, next, '/validations/client/missing-child')

        if (isNextDev) {
          await expectRedbox(
            browser,
            `
         {
           "description": "No children were passed to <Link> with \`href\` of \`/about\` but one child is required https://nextjs.org/docs/messages/link-no-children",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "app/validations/client/missing-child/page.tsx (6:10) @ Page
         > 6 |   return <Link href="/about" legacyBehavior></Link>
             |          ^",
           "stack": [
             "Page app/validations/client/missing-child/page.tsx (6:10)",
           ],
         }
        `
          )
        } else {
          const output = getContentBetween({
            input: await newConsoleOutput(),
            endContent: '   at',
          })

          await expectInlineSnapshot(
            output,
            `"⨯ Error: React.Children.only expected to receive a single React element child."`
          )
        }
      })

      test('errors if there are multiple children', async ({ browser }) => {
        await openPage(browser, next, '/validations/client/multiple-children')

        if (isNextDev) {
          await expectRedbox(
            browser,
            `
         {
           "description": "Multiple children were passed to <Link> with \`href\` of \`/about\` but only one child is supported https://nextjs.org/docs/messages/link-multiple-children 
         Open your browser's console to view the Component stack trace.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "app/validations/client/multiple-children/page.tsx (7:5) @ Page
         >  7 |     <Link href="/about" legacyBehavior>
              |     ^",
           "stack": [
             "Page app/validations/client/multiple-children/page.tsx (7:5)",
           ],
         }
        `
          )
        } else {
          const output = getContentBetween({
            input: await newConsoleOutput(),
            endContent: '   at',
          })

          await expectInlineSnapshot(
            output,
            `"⨯ Error: React.Children.only expected to receive a single React element child."`
          )
        }
      })

      test('does not warn or throw if you pass a child component', async ({ browser }) => {
        await openPage(browser, next, '/validations/client/child-component')

        if (isNextDev) {
          await overlay(browser).waitForNoRedbox()
        } else {
          expect(await newConsoleOutput()).toEqual('')
        }
      })

      test('warns and throws an error if the child is lazy JSX', async ({ browser }) => {
        await openPage(browser, next, '/validations/client/lazy-jsx')

        if (isNextDev) {
          await expectRedbox(
            browser,
            `
         {
           "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
           "environmentLabel": null,
           "label": "Runtime Error",
           "source": "app/validations/client/lazy-jsx/page.tsx (9:7) @ Page
         >  9 |       <Link href="/about" legacyBehavior passHref>
              |       ^",
           "stack": [
             "Page app/validations/client/lazy-jsx/page.tsx (9:7)",
           ],
         }
        `
          )
        } else {
          const output = getContentBetween({
            input: await newConsoleOutput(),
            endContent: '   at',
          })

          await expectInlineSnapshot(
            output,
            `"⨯ Error: \`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag."`
          )
        }
      })
    })
  })
}
