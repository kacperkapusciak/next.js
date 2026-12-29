import path from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { isTurbopack, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'
import { retry } from '../../../e2e/element-reads.util.ts'
import { elementText } from '../../app-dir/element.util.ts'
import { bodyText, cliOutput, createHmrApp, type HmrOptions } from './hmr.util.ts'

// The old `retry(..., 10_000)` let a try that began in time finish its own 5 s redbox wait.
const redboxRetryTimeout = 15_000

const trimEndMultiline = (text: string) =>
  text
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')

export function runErrorRecoveryHmrTest({ source, nextConfig }: HmrOptions) {
  const next = createHmrApp({ source, nextConfig })
  const { basePath } = nextConfig
  const runPageLoadsSeparately = isTurbopack && !process.env.NEXT_RSPACK

  // Webpack and Rspack collect the final trace across these cases in one fixture.
  if (!runPageLoadsSeparately) {
    registerPageAvailabilityCases(next, basePath)
  }

  test('should detect syntax errors and recover', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about2')
    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      path.join('pages', 'hmr', 'about2.js'),
      (content) => content!.replace('</div>', 'div'),
      async () => {
        await overlay(browser).waitForRedbox()
        const source = await next.call<string>(
          'normalizeTestDirContent',
          await overlay(browser).getRedboxSource()
        )

        if (isTurbopack) {
          await expectInlineSnapshot(
            source,
            `
                  "./pages/hmr/about2.js (7:1)
                  Error: Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?
                    5 |     div
                    6 |   )
                  > 7 | }
                      | ^
                    8 |

                  Parsing ecmascript source code failed"
                `
          )
        } else if (process.env.NEXT_RSPACK) {
          await expectInlineSnapshot(
            trimEndMultiline(source),
            `
           "./pages/hmr/about2.js
             ╰─▶   × Error:   x Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?
                   │    ,-[7:1]
                   │  4 |       <p>This is the about page.</p>
                   │  5 |     div
                   │  6 |   )
                   │  7 | }
                   │    : ^
                   │    \`----
                   │   x Expected '</', got '<eof>'
                   │    ,-[7:3]
                   │  5 |     div
                   │  6 |   )
                   │  7 | }
                   │    \`----
                   │
                   │
                   │ Caused by:
                   │     Syntax Error

           Import trace for requested module:
           ./pages/hmr/about2.js"
          `
          )
        } else {
          await expectInlineSnapshot(
            source,
            `
                     "./pages/hmr/about2.js
                     Error:   x Unexpected token. Did you mean \`{'}'}\` or \`&rbrace;\`?
                        ,-[7:1]
                      4 |       <p>This is the about page.</p>
                      5 |     div
                      6 |   )
                      7 | }
                        : ^
                        \`----
                       x Expected '</', got '<eof>'
                        ,-[7:3]
                      5 |     div
                      6 |   )
                      7 | }
                        \`----

                     Caused by:
                         Syntax Error

                     Import trace for requested module:
                     ./pages/hmr/about2.js"
                  `
          )
        }
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
  })

  if (!isTurbopack) {
    // Turbopack doesn't have this restriction
    test('should show the error on all pages', async ({ browser }) => {
      await openPage(browser, next, basePath + '/hmr/contact')
      await (await fetch(next.url + basePath + '/hmr/about2')).text()

      await next.patchFile(
        path.join('pages', 'hmr', 'about2.js'),
        (content) => content!.replace('</div>', 'div'),
        async () => {
          // Ensure dev server has time to break:
          await setTimeout(2000)

          await overlay(browser).waitForRedbox()
          expect(await overlay(browser).getRedboxSource()).toContain("Expected '</', got '<eof>'")
        }
      )

      await retry(async () => {
        expect(await bodyText(browser)).toMatch(/This is the contact page/)
      })
    })
  }

  test('should detect runtime errors on the module scope', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about3')

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      path.join('pages', 'hmr', 'about3.js'),
      (content) => content!.replace('export', 'aa=20;\nexport'),
      async () => {
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toMatch(/aa is not defined/)
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
  })

  test('should recover from errors in the render function', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about4')

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      path.join('pages', 'hmr', 'about4.js'),
      (content) => content!.replace('return', 'throw new Error("an-expected-error");\nreturn'),
      async () => {
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxSource()).toMatch(/an-expected-error/)
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
  })

  test('should recover after exporting an invalid page', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about5')

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      path.join('pages', 'hmr', 'about5.js'),
      (content) => content!.replace('export default', 'export default {};\nexport const fn ='),
      async () => {
        await overlay(browser).waitForRedbox()
        await expectInlineSnapshot(
          await overlay(browser).getRedboxDescription(),
          `"The default export is not a React Component in page: "/hmr/about5""`
        )
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
  })

  test('should recover after a bad return from the render function', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about6')

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      path.join('pages', 'hmr', 'about6.js'),
      (content) =>
        content!.replace('export default', 'export default () => /search/;\nexport const fn ='),
      async () => {
        await overlay(browser).waitForRedbox()
        // TODO: Replace this when webpack 5 is the default
        expect(await overlay(browser).getRedboxHeader()).toMatch(
          `Objects are not valid as a React child (found: [object RegExp]). If you meant to render a collection of children, use an array instead.`
        )
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
  })

  test('should recover after undefined exported as default', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about7')
    const aboutPage = path.join('pages', 'hmr', 'about7.js')

    const aboutContent = await next.call<string>('readFile', aboutPage)
    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      aboutPage,
      aboutContent.replace('export default', 'export default undefined;\nexport const fn ='),
      async () => {
        await overlay(browser).waitForRedbox()
        await expectInlineSnapshot(
          await overlay(browser).getRedboxDescription(),
          `"The default export is not a React Component in page: "/hmr/about7""`
        )
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
    await overlay(browser).waitForNoRedbox()
  })

  if (!runPageLoadsSeparately) {
    registerPageLoadErrorCases(next, basePath)
  }

  if (!isTurbopack) {
    test('should have client HMR events in trace file', async () => {
      const traceData = await next.call<string>('readFile', '.next/dev/trace')
      expect(traceData).toContain('client-hmr-latency')
      expect(traceData).toContain('client-error')
      expect(traceData).toContain('client-success')
      expect(traceData).toContain('client-full-reload')
    })
  }
}

export function runErrorRecoveryPageLoadsHmrTest({ source, nextConfig }: HmrOptions) {
  const next = createHmrApp({ source, nextConfig })
  const { basePath } = nextConfig

  registerPageAvailabilityCases(next, basePath)
  registerPageLoadErrorCases(next, basePath)
}

function registerPageAvailabilityCases(next: NextApp, basePath: string) {
  test('should recover from 404 after a page has been added', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/new-page')

    expect(await elementText(browser, 'body')).toMatch(/This page could not be found/)

    expect(await cliOutput(next)).toContain('GET /hmr/new-page 404')
    let cliOutputLength = (await cliOutput(next)).length

    // Add the page
    await next.patchFile(
      path.join('pages', 'hmr', 'new-page.js'),
      'export default () => (<div id="new-page">the-new-page</div>)',
      async () => {
        await retry(async () => {
          expect(await bodyText(browser)).toMatch(/the-new-page/)
        }, 15_000)
        expect((await cliOutput(next)).slice(cliOutputLength)).toContain('GET /hmr/new-page 200')
        cliOutputLength = (await cliOutput(next)).length
      }
    )

    // page was deleted at the end of patchFile
    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This page could not be found/)
    }, 15_000)
    expect((await cliOutput(next)).slice(cliOutputLength)).toContain('GET /hmr/new-page 404')
  })

  test('should recover from 404 after a page has been added with dynamic segments', async ({
    browser,
  }) => {
    await openPage(browser, next, basePath + '/hmr/foo/page')

    expect(await elementText(browser, 'body')).toMatch(/This page could not be found/)

    expect(await cliOutput(next)).toContain('GET /hmr/foo/page 404')
    let cliOutputLength = (await cliOutput(next)).length

    // Add the page
    await next.patchFile(
      path.join('pages', 'hmr', '[foo]', 'page.js'),
      'export default () => (<div id="new-page">the-new-page</div>)',
      async () => {
        await retry(async () => {
          expect(await bodyText(browser)).toMatch(/the-new-page/)
        }, 15_000)
        expect((await cliOutput(next)).slice(cliOutputLength)).toContain('GET /hmr/foo/page 200')
        cliOutputLength = (await cliOutput(next)).length
      }
    )

    // page was deleted at the end of patchFile
    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This page could not be found/)
    }, 15_000)
    expect((await cliOutput(next)).slice(cliOutputLength)).toContain('GET /hmr/foo/page 404')
  })
  test(
    'should not continously poll a custom error page',
    { skip: isTurbopack && 'this test fails frequently with turbopack' },
    async ({ browser }) => {
      await next.patchFile(
        path.join('pages', '_error.js'),
        outdent`
          function Error({ statusCode, message, count }) {
            return (
              <div>
                Error Message: {message}
              </div>
            )
          }

          Error.getInitialProps = async ({ res, err }) => {
            const statusCode = res ? res.statusCode : err ? err.statusCode : 404
            console.log('getInitialProps called');
            return {
              statusCode,
              message: err ? err.message : 'Oops...',
            }
          }

          export default Error
        `,
        async () => {
          // navigate to a 404 page
          await openPage(browser, next, basePath + '/does-not-exist')

          await retry(async () => {
            expect(await cliOutput(next)).toMatch(/getInitialProps called/)
          })

          const outputIndex = (await cliOutput(next)).length

          // wait a few seconds to ensure polling didn't happen
          await setTimeout(3000)

          const logOccurrences =
            (await cliOutput(next)).slice(outputIndex).split('getInitialProps called').length - 1
          expect(logOccurrences).toBe(0)
        }
      )
    }
  )
}

function registerPageLoadErrorCases(next: NextApp, basePath: string) {
  test('should recover after webpack parse error in an imported file', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about8')

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      path.join('pages', 'hmr', 'about8.js'),
      (content) =>
        content!.replace(
          'export default',
          'import "../../components/parse-error.xyz"\nexport default'
        ),
      async () => {
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toMatch('Build Error')

        if (isTurbopack) {
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
           "./pages/hmr/about8.js (1:1)
           Error: Unknown module type
           > 1 | import "../../components/parse-error.xyz"
               | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
             2 | export default function Page() {
             3 |   return (
             4 |     <div className="hmr-about-page">

           components/parse-error.xyz doesn't have an associated module type. Use a known file extension, or register a loader for it.

           Read more: https://nextjs.org/docs/app/api-reference/config/next-config-js/turbopack#configuring-webpack-loaders"
          `
          )
        } else if (process.env.NEXT_RSPACK) {
          await expectInlineSnapshot(
            trimEndMultiline((await overlay(browser).getRedboxSource())!),
            `
           "./components/parse-error.xyz
             × Module parse failed:
             ╰─▶   × JavaScript parse error: Expression expected
                    ╭─[3:0]
                  1 │ This
                  2 │ is
                  3 │ }}}
                    · ─
                  4 │ invalid
                  5 │ js
                    ╰────

             help:
                   You may need an appropriate loader to handle this file type.

           Import trace for requested module:
           ./components/parse-error.xyz
           ./pages/hmr/about8.js"
          `
          )
        } else {
          await expectInlineSnapshot(
            await overlay(browser).getRedboxSource(),
            `
                      "./components/parse-error.xyz
                      Module parse failed: Unexpected token (3:0)
                      You may need an appropriate loader to handle this file type, currently no loaders are configured to process this file. See https://webpack.js.org/concepts#loaders
                      | This
                      | is
                      > }}}
                      | invalid
                      | js

                      Import trace for requested module:
                      ./components/parse-error.xyz
                      ./pages/hmr/about8.js"
                  `
          )
        }
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
    await overlay(browser).waitForNoRedbox()
  })

  test('should recover after loader parse error in an imported file', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/about9')

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })

    await next.patchFile(
      path.join('pages', 'hmr', 'about9.js'),
      (content) =>
        content!.replace(
          'export default',
          'import "../../components/parse-error.js"\nexport default'
        ),
      async () => {
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toMatch('Build Error')
        let redboxSource = (await overlay(browser).getRedboxSource())!

        redboxSource = redboxSource.replace(`${next.testDir}`, '.')
        if (isTurbopack) {
          await expectInlineSnapshot(
            await next.call<string>('normalizeTestDirContent', redboxSource),
            `
                    "./components/parse-error.js (3:1)
                    Error: Expression expected
                      1 | This
                      2 | is
                    > 3 | }}}
                        | ^
                      4 | invalid
                      5 | js

                    Parsing ecmascript source code failed

                    Import traces:
                      Browser:
                        ./components/parse-error.js
                        ./pages/hmr/about9.js

                      SSR:
                        ./components/parse-error.js
                        ./pages/hmr/about9.js"
                  `
          )
        } else if (process.env.NEXT_RSPACK) {
          await expectInlineSnapshot(
            trimEndMultiline(await next.call<string>('normalizeTestDirContent', redboxSource)),
            `
           "./components/parse-error.js
             ╰─▶   × Error:   x Expression expected
                   │    ,-[3:1]
                   │  1 | This
                   │  2 | is
                   │  3 | }}}
                   │    : ^
                   │  4 | invalid
                   │  5 | js
                   │    \`----
                   │
                   │
                   │ Caused by:
                   │     Syntax Error

           Import trace for requested module:
           ./components/parse-error.js
           ./pages/hmr/about9.js"
          `
          )
        } else {
          redboxSource = redboxSource.substring(0, redboxSource.indexOf('`----'))

          await expectInlineSnapshot(
            await next.call<string>('normalizeTestDirContent', redboxSource),
            `
            "./components/parse-error.js
            Error:   x Expression expected
               ,-[3:1]
             1 | This
             2 | is
             3 | }}}
               : ^
             4 | invalid
             5 | js
               "
          `
          )
        }
      }
    )

    await retry(async () => {
      expect(await bodyText(browser)).toMatch(/This is the about page/)
    })
    await overlay(browser).waitForNoRedbox()
  })

  test('should recover from errors in getInitialProps in client', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr')
    const erroredPage = path.join('pages', 'hmr', 'error-in-gip.js')
    const errorContent = await next.call<string>('readFile', erroredPage)
    await browser.locator('#error-in-gip-link').first().click({ timeout: 5_000 })

    await overlay(browser).waitForRedbox()
    await expectInlineSnapshot(
      await overlay(browser).getRedboxDescription(),
      `"an-expected-error-in-gip"`
    )

    await next.patchFile(
      erroredPage,
      (content) => content!.replace('throw error', 'return {}'),
      async () => {
        await retry(async () => {
          expect(await bodyText(browser)).toMatch(/Hello/)
        })

        await next.patchFile(erroredPage, errorContent)

        await retry(async () => {
          await browser.reload()
          const text = await bodyText(browser)
          if (text.includes('Hello')) {
            throw new Error('waiting')
          }
          await overlay(browser).waitForRedbox()
          expect(await overlay(browser).getRedboxSource()).toMatch(/an-expected-error-in-gip/)
        }, redboxRetryTimeout)
      }
    )
  })

  test('should recover after an error reported via SSR', async ({ browser }) => {
    await openPage(browser, next, basePath + '/hmr/error-in-gip')
    await overlay(browser).waitForRedbox()
    await expectInlineSnapshot(
      await overlay(browser).getRedboxDescription(),
      `"an-expected-error-in-gip"`
    )

    await next.patchFile(
      path.join('pages', 'hmr', 'error-in-gip.js'),
      (content) => content!.replace('throw error', 'return {}'),
      async () => {
        await retry(async () => {
          expect(await bodyText(browser)).toMatch(/Hello/)
        })
      }
    )

    await retry(async () => {
      await browser.reload()
      const text = await bodyText(browser)
      if (text.includes('Hello')) {
        throw new Error('waiting')
      }
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxSource()).toMatch(/an-expected-error-in-gip/)
    }, redboxRetryTimeout)
  })
}
