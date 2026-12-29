// Ported from test/e2e/react-compiler/react-compiler.test.ts
import { stripVTControlCharacters } from 'node:util'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectCollapsedRedbox, overlay } from '../../../support/overlay.ts'
import { innerText } from '../../../support/page.ts'

const isReact18 = Boolean(process.env.NEXT_TEST_REACT_VERSION?.startsWith('18'))
const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

function normalizeCodeLocInfo(str: string) {
  return (
    str &&
    str.replace(/^ +(?:at|in) ([\S]+)[^\n]*/gm, function (m, name) {
      const dot = name.lastIndexOf('.')
      if (dot !== -1) {
        name = name.slice(dot + 1)
      }
      return '    at ' + name + (/\d/.test(m) ? ' (**)' : '')
    })
  )
}

// TODO(deploy-test-completion): Remove this suite from the deploy manifest.
// It was excluded as a known deploy failure without a documented root cause.
for (const variant of ['default', 'babelrc', 'rust'] as const) {
  test.describe(`react-compiler ${variant}`, () => {
    if (variant === 'rust' && !isTurbopack) {
      test.skip('rust react-compiler requires Turbopack', () => {})
      return
    }

    const dependencies = isNextDeploy
      ? // `link` is incompatible with the npm version used when this test is deployed
        {
          'reference-library': 'file:./reference-library',
        }
      : {
          'reference-library': 'link:./reference-library',
        }
    const next = createNextApp({
      source: 'test/e2e/react-compiler/react-compiler.test.ts',
      setup: {
        ...(variant === 'babelrc'
          ? {}
          : {
              files: {
                app: fileRef('app'),
                pages: fileRef('pages'),
                'next.config.js':
                  variant === 'rust'
                    ? `
                      /** @type {import('next').NextConfig} */
                      module.exports = {
                        reactCompiler: true,
                        experimental: { turbopackRustReactCompiler: true },
                        reactProductionProfiling: true,
                      }
                    `
                    : fileRef('next.config.js'),
                'reference-library': fileRef('reference-library'),
              },
            }),
        // TODO: set only config instead once bundlers are consistent
        buildArgs: ['--profile'],
        dependencies: {
          'babel-plugin-react-compiler': '0.0.0-experimental-3fde738-20250918',
          // For React versions below 19, need to install react-compiler-runtime.
          // https://react.dev/reference/react-compiler/target#targeting-react-17-or-18
          ...(isReact18 ? { 'react-compiler-runtime': 'latest' } : {}),
          ...dependencies,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const readCliOutput = () => next.get<string>('cliOutput')

    test('should memoize Components', async ({ browser }) => {
      await openPage(browser, next, '/')
      const commits = browser.locator('[data-testid="parent-commits"]')

      expect(await browser.evaluate('window.staticChildRenders')).toEqual(1)
      await expect(commits).toHaveText('Parent commits: 1')

      const button = browser.locator('button').first()
      await button.click()
      await button.click()
      await button.click()

      expect(await browser.evaluate('window.staticChildRenders')).toEqual(1)
      await expect(commits).toHaveText('Parent commits: 4')
    })

    test('should memoize Pages Router Components', async ({ browser }) => {
      await openPage(browser, next, '/pages-router')
      const commits = browser.locator('[data-testid="parent-commits"]')

      expect(await browser.evaluate('window.staticChildRenders')).toEqual(1)
      await expect(commits).toHaveText('Parent commits: 1')

      const button = browser.locator('button').first()
      await button.click()
      await button.click()
      await button.click()

      expect(await browser.evaluate('window.staticChildRenders')).toEqual(1)
      await expect(commits).toHaveText('Parent commits: 4')
    })

    test('should work with a library that uses the react-server condition', async () => {
      const outputIndex = (await readCliOutput()).length
      await (await fetch(next.url + '/library-react-server')).text()

      const cliOutput = stripVTControlCharacters((await readCliOutput()).slice(outputIndex))
      expect(cliOutput).not.toMatch(/error/)
    })

    test('should work with a library using use client', async () => {
      const outputIndex = (await readCliOutput()).length
      await (await fetch(next.url + '/library-client')).text()

      const cliOutput = stripVTControlCharacters((await readCliOutput()).slice(outputIndex))
      expect(cliOutput).not.toMatch(/error/)
    })

    // TODO: The Rust port of the React Compiler does not yet implement the
    // `Page[useEffect()]` naming heuristic that the Babel plugin applies, so the
    // memoized temporaries surface as `t0`, `t1`, … in stack frames.
    //
    // Re-enable once `nextjs_react_compiler` learns to set debug names on generated
    // expressions.
    test(
      'should name functions in dev',
      { skip: variant === 'rust' && 'the Rust React Compiler does not name functions yet' },
      async ({ browser }) => {
        await openPage(browser, next, '/function-naming')
        await browser
          .locator('[data-testid="call-frame"][aria-busy="false"]')
          .waitFor({ timeout: 5_000 })

        const callFrame = await innerText(browser, '[data-testid="call-frame"]')
        const devFunctionName =
          variant === 'babelrc' && !isTurbopack
            ? // next/babel transpiles away arrow functions defeating the React Compiler naming
              // TODO: Does Webpack or Turbopack get the Babel config right?
              'PageUseEffect'
            : // expected naming heuristic from React Compiler. This may change in future.
              // Just make sure this is the heuristic from the React Compiler not something else.
              'Page[useEffect()]'
        if (isNextDev) {
          await expectCollapsedRedbox(
            browser,
            `
         {
           "description": "test-top-frame",
           "environmentLabel": null,
           "label": "Console Error",
           "source": "app/function-naming/page.tsx (8:19) @ ${devFunctionName}
         >  8 |     const error = new Error('test-top-frame')
              |                   ^",
           "stack": [
             "${devFunctionName} app/function-naming/page.tsx (8:19)",
           ],
         }
        `
          )
          // We care more about the sourcemapped frame in the Redbox.
          // This assertion is only here to show that the negative assertion below is valid.
          expect(normalizeCodeLocInfo(callFrame)).toEqual(`    at ${devFunctionName} (**)`)
        } else {
          expect(normalizeCodeLocInfo(callFrame)).not.toEqual(`    at ${devFunctionName} (**)`)
        }
      }
    )

    test('throws if the React Compiler is used in a React Server environment', async ({
      browser,
    }) => {
      const outputIndex = (await readCliOutput()).length
      await openPage(browser, next, '/library-missing-react-server')

      const cliOutput = normalizeCodeLocInfo(
        stripVTControlCharacters((await readCliOutput()).slice(outputIndex))
      )
      if (isNextDev) {
        // TODO(NDX-663): Unhelpful error message.
        // Should say that the library should have a react-server entrypoint that doesn't use the React Compiler.
        expect(cliOutput).toContain(
          "⨯ TypeError: Cannot read properties of undefined (reading 'H')" +
            // location not important. Just that this is the only frame.
            // TODO: Stack should start at product code. Possible React limitation.
            '\n    at Container (**)' +
            // Will just point to original file location
            '\n  2 |'
        )

        await overlay(browser).waitForRedbox()
      }
    })
  })
}
