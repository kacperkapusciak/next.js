// Ported from test/development/acceptance-app/ReactRefreshLogBox-error-interactions.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import {
  createSandbox,
  expectCollapsedRedbox,
  expectInlineSnapshot,
  expectRedbox,
  overlay,
} from '../../../support/overlay.ts'

test.describe('ReactRefreshLogBox app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/ReactRefreshLogBox-error-interactions.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
      patchFileDelay: 1000,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should strip whitespace correctly with newline', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'index.js',
      outdent`
        export default function Page() {
          return (
            <>
              <p>index page</p>

              <a onClick={() => {
                throw new Error('idk')
              }}>
                click me
              </a>
            </>
          )
        }
      `
    )
    await browser.locator('a').first().click({ timeout: 5_000 })

    await expectRedbox(browser, `"Expected Redbox but found no visible one."`)
  })

  test('logbox: anchors links in error messages', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'index.js',
      outdent`
        import { useCallback } from 'react'

        export default function Index() {
          const boom = useCallback(() => {
            throw new Error('end https://nextjs.org')
          }, [])
          return (
            <main>
              <button onClick={boom}>Boom!</button>
            </main>
          )
        }
      `
    )

    await browser.locator('button').first().click({ timeout: 5_000 })

    await expectCollapsedRedbox(
      browser,
      `
     {
       "description": "end https://nextjs.org",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "index.js (5:11) @ Index.useCallback[boom]
     > 5 |     throw new Error('end https://nextjs.org')
         |           ^",
       "stack": [
         "Index.useCallback[boom] index.js (5:11)",
         "button <anonymous>",
         "Index index.js (9:7)",
         "Page app/page.js (4:10)",
       ],
     }
    `
    )

    expect(
      await session.evaluate(
        () =>
          document
            .querySelector('body nextjs-portal')!
            .shadowRoot!.querySelectorAll('#nextjs__container_errors_desc a').length
      )
    ).toBe(1)
    await expectInlineSnapshot(
      await session.evaluate(
        () =>
          (
            document
              .querySelector('body nextjs-portal')!
              .shadowRoot!.querySelector('#nextjs__container_errors_desc a:nth-of-type(1)') as any
          ).href
      ),
      `"https://nextjs.org/"`
    )

    await session.patch(
      'index.js',
      outdent`
        import { useCallback } from 'react'

        export default function Index() {
          const boom = useCallback(() => {
            throw new Error('https://nextjs.org start')
          }, [])
          return (
            <main>
              <button onClick={boom}>Boom!</button>
            </main>
          )
        }
      `
    )

    await browser.locator('button').first().click({ timeout: 5_000 })

    await expectRedbox(
      browser,
      `
     {
       "description": "https://nextjs.org start",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "index.js (5:11) @ Index.useCallback[boom]
     > 5 |     throw new Error('https://nextjs.org start')
         |           ^",
       "stack": [
         "Index.useCallback[boom] index.js (5:11)",
         "button <anonymous>",
         "Index index.js (9:7)",
         "Page app/page.js (4:10)",
       ],
     }
    `
    )
    expect(
      await session.evaluate(
        () =>
          document
            .querySelector('body nextjs-portal')!
            .shadowRoot!.querySelectorAll('#nextjs__container_errors_desc a').length
      )
    ).toBe(1)
    await expectInlineSnapshot(
      await session.evaluate(
        () =>
          (
            document
              .querySelector('body nextjs-portal')!
              .shadowRoot!.querySelector('#nextjs__container_errors_desc a:nth-of-type(1)') as any
          ).href
      ),
      `"https://nextjs.org/"`
    )

    await session.patch(
      'index.js',
      outdent`
        import { useCallback } from 'react'

        export default function Index() {
          const boom = useCallback(() => {
            throw new Error('middle https://nextjs.org end')
          }, [])
          return (
            <main>
              <button onClick={boom}>Boom!</button>
            </main>
          )
        }
      `
    )

    await browser.locator('button').first().click({ timeout: 5_000 })

    await expectRedbox(
      browser,
      `
     {
       "description": "middle https://nextjs.org end",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "index.js (5:11) @ Index.useCallback[boom]
     > 5 |     throw new Error('middle https://nextjs.org end')
         |           ^",
       "stack": [
         "Index.useCallback[boom] index.js (5:11)",
         "button <anonymous>",
         "Index index.js (9:7)",
         "Page app/page.js (4:10)",
       ],
     }
    `
    )
    expect(
      await session.evaluate(
        () =>
          document
            .querySelector('body nextjs-portal')!
            .shadowRoot!.querySelectorAll('#nextjs__container_errors_desc a').length
      )
    ).toBe(1)
    await expectInlineSnapshot(
      await session.evaluate(
        () =>
          (
            document
              .querySelector('body nextjs-portal')!
              .shadowRoot!.querySelector('#nextjs__container_errors_desc a:nth-of-type(1)') as any
          ).href
      ),
      `"https://nextjs.org/"`
    )

    await session.patch(
      'index.js',
      outdent`
        import { useCallback } from 'react'

        export default function Index() {
          const boom = useCallback(() => {
            throw new Error('multiple https://nextjs.org links http://example.com')
          }, [])
          return (
            <main>
              <button onClick={boom}>Boom!</button>
            </main>
          )
        }
      `
    )

    await browser.locator('button').first().click({ timeout: 5_000 })

    await expectRedbox(
      browser,
      `
     {
       "description": "multiple https://nextjs.org links http://example.com",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "index.js (5:11) @ Index.useCallback[boom]
     > 5 |     throw new Error('multiple https://nextjs.org links http://example.com')
         |           ^",
       "stack": [
         "Index.useCallback[boom] index.js (5:11)",
         "button <anonymous>",
         "Index index.js (9:7)",
         "Page app/page.js (4:10)",
       ],
     }
    `
    )
    expect(
      await session.evaluate(
        () =>
          document
            .querySelector('body nextjs-portal')!
            .shadowRoot!.querySelectorAll('#nextjs__container_errors_desc a').length
      )
    ).toBe(2)
    await expectInlineSnapshot(
      await session.evaluate(
        () =>
          (
            document
              .querySelector('body nextjs-portal')!
              .shadowRoot!.querySelector('#nextjs__container_errors_desc a:nth-of-type(1)') as any
          ).href
      ),
      `"https://nextjs.org/"`
    )
    expect(
      await session.evaluate(
        () =>
          (
            document
              .querySelector('body nextjs-portal')!
              .shadowRoot!.querySelector('#nextjs__container_errors_desc a:nth-of-type(2)') as any
          ).href
      )
    ).toBe('http://example.com/')
  })

  // TODO-APP: Catch errors that happen before useEffect
  // The source checks for a redbox without a snapshot.
  test(
    'non-Error errors are handled properly',
    { skip: 'TODO-APP: Catch errors that happen before useEffect' },
    async ({ browser }) => {
      await using sandbox = await createSandbox(browser, next)
      const { session } = sandbox

      await session.patch(
        'index.js',
        outdent`
        export default () => {
          throw {'a': 1, 'b': 'x'};
          return (
            <div>hello</div>
          )
        }
      `
      )

      await expectRedbox(browser, '')

      // fix previous error
      await session.patch(
        'index.js',
        outdent`
        export default () => {
          return (
            <div>hello</div>
          )
        }
      `
      )
      await session.waitForNoRedbox()
      await session.patch(
        'index.js',
        outdent`
        class Hello {}

        export default () => {
          throw Hello
          return (
            <div>hello</div>
          )
        }
      `
      )

      await expectRedbox(browser, '')

      // fix previous error
      await session.patch(
        'index.js',
        outdent`
        export default () => {
          return (
            <div>hello</div>
          )
        }
      `
      )
      await session.waitForNoRedbox()
      await session.patch(
        'index.js',
        outdent`
        export default () => {
          throw "string error"
          return (
            <div>hello</div>
          )
        }
      `
      )

      await expectRedbox(browser, '')

      // fix previous error
      await session.patch(
        'index.js',
        outdent`
        export default () => {
          return (
            <div>hello</div>
          )
        }
      `
      )
      await session.waitForNoRedbox()
      await session.patch(
        'index.js',
        outdent`
        export default () => {
          throw null
          return (
            <div>hello</div>
          )
        }
      `
      )

      await expectRedbox(browser, '')
    }
  )

  test('Unhandled errors and rejections opens up in the minimized state', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    const file = outdent`
      export default function Index() {
        //
        setTimeout(() => {
          throw new Error('Unhandled error')
        }, 0)
        setTimeout(() => {
          Promise.reject(new Error('Undhandled rejection'))
        }, 0)
        return (
          <>
            <button
              id="unhandled-error"
              onClick={() => {
                throw new Error('Unhandled error')
              }}
            >
              Unhandled error
            </button>
            <button
              id="unhandled-rejection"
              onClick={() => {
                Promise.reject(new Error('Undhandled rejection'))
              }}
            >
              Unhandled rejection
            </button>
          </>
        )
      }
    `

    await session.patch('index.js', file)

    // Unhandled error and rejection in setTimeout
    await expect.poll(() => overlay(browser).getToastErrorCount(), { timeout: 3_000 }).toBe(2)

    // Unhandled error in event handler
    await browser.locator('#unhandled-error').first().click({ timeout: 5_000 })
    await expect.poll(() => overlay(browser).getToastErrorCount(), { timeout: 3_000 }).toBe(3)

    // Unhandled rejection in event handler
    await browser.locator('#unhandled-rejection').first().click({ timeout: 5_000 })
    await expect.poll(() => overlay(browser).getToastErrorCount(), { timeout: 3_000 }).toBe(4)
    await session.waitForNoRedbox()

    // Add Component error
    await session.patch(
      'index.js',
      file.replace('//', "if (typeof window !== 'undefined') throw new Error('Component error')")
    )

    // Render error should "win" and show up in fullscreen
    await expectRedbox(
      browser,
      `
     {
       "description": "Component error",
       "environmentLabel": null,
       "label": "Runtime Error",
       "source": "index.js (2:44) @ Index
     > 2 |   if (typeof window !== 'undefined') throw new Error('Component error')
         |                                            ^",
       "stack": [
         "Index index.js (2:44)",
         "Page app/page.js (4:10)",
       ],
     }
    `
    )
  })
})
