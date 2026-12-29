// Ported from test/development/sass-error/index.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../support/overlay.ts'

test.describe('app dir - css', () => {
  const next = createNextApp({
    source: 'test/development/sass-error/index.test.ts',
    setup: {
      dependencies: {
        sass: 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('sass support', () => {
    test.describe('error handling', { skip: !isTurbopack && 'Turbopack only' }, () => {
      test('should use original source points for sass errors', async ({ browser }) => {
        await openPage(browser, next, '/sass-error')

        await overlay(browser).waitForRedbox()
        const source = await overlay(browser).getRedboxSource()

        // css-loader does not report an error for this case
        await expectInlineSnapshot(
          source,
          `
           "./app/global.scss (45:1)
           Error: Parsing CSS source code failed
             43 | }
             44 |
           > 45 | input.defaultCheckbox::before path {
                | ^
             46 |   fill: currentColor;
             47 | }
             48 |

           Pseudo-elements like '::before' or '::after' can't be followed by selectors like 'Ident("path")'

           Generated code of PostCSS transform of loaders [next/dist/build/webpack/loaders/resolve-url-loader/index, next/dist/compiled/sass-loader] transform of file content of app/global.scss:
           ./app/global.scss.css:46:30
             44 | }
             45 |
           > 46 | input.defaultCheckbox::before path {
                |                              ^
             47 |   fill: currentColor;
             48 | }
             49 |

           Import trace:
             Client Component Browser:
               ./app/global.scss.css [Client Component Browser]
               ./app/layout.js [Client Component Browser]
               ./app/layout.js [Server Component]"
          `
        )
      })
    })
  })
})
