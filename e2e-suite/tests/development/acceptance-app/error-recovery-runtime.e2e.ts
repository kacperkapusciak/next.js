// Ported from test/development/acceptance-app/error-recovery-runtime.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectCollapsedRedbox, expectRedbox } from '../../../support/overlay.ts'

test.describe('Error recovery app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/error-recovery-runtime.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('can recover from a event handler error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'index.js',
      outdent`
        import { useCallback, useState } from 'react'

        export default function Index() {
          const [count, setCount] = useState(0)
          const increment = useCallback(() => {
            setCount(c => c + 1)
            throw new Error('oops')
          }, [setCount])
          return (
            <main>
              <p>{count}</p>
              <button onClick={increment}>Increment</button>
            </main>
          )
        }
      `
    )

    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('0')
    await browser.locator('button').first().click({ timeout: 5_000 })
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('1')

    if (isTurbopack) {
      // TODO(veil): Location of Page should be app/page.js
      // TODO(sokra): The location is wrong because of an bug with HMR and source maps.
      // When the code `index.js` changes, this also moves the locations of `app/page.js` in the bundled file.
      // So the SourceMap is updated to reflect that. But the browser still has the old bundled file loaded.
      // So we look up locations from the old bundle in the new source maps, which leads to mismatched locations.
      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "oops",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "index.js (7:11) @ Index.useCallback[increment]
       >  7 |     throw new Error('oops')
            |           ^",
         "stack": [
           "Index.useCallback[increment] index.js (7:11)",
           "button <anonymous>",
           "Index index.js (12:7)",
           "Page app/page.js (4:10)",
         ],
       }
      `
      )
    } else {
      await expectCollapsedRedbox(
        browser,
        `
       {
         "description": "oops",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "index.js (7:11) @ Index.useCallback[increment]
       >  7 |     throw new Error('oops')
            |           ^",
         "stack": [
           "Index.useCallback[increment] index.js (7:11)",
           "button <anonymous>",
           "Index index.js (12:7)",
           "Page app/page.js (4:10)",
         ],
       }
      `
      )
    }

    await session.patch(
      'index.js',
      outdent`
        import { useCallback, useState } from 'react'

        export default function Index() {
          const [count, setCount] = useState(0)
          const increment = useCallback(() => setCount(c => c + 1), [setCount])
          return (
            <main>
              <p>Count: {count}</p>
              <button onClick={increment}>Increment</button>
            </main>
          )
        }
      `
    )

    await session.waitForNoRedbox()
    expect(await session.hasErrorToast()).toBe(false)

    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('Count: 1')
    await browser.locator('button').first().click({ timeout: 5_000 })
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('Count: 2')

    await session.waitForNoRedbox()
    expect(await session.hasErrorToast()).toBe(false)
  })

  test('server component can recover from a component error', async ({ browser }) => {
    const type = 'server'
    await using sandbox = await createSandbox(browser, next, undefined, '/' + type)
    const { session } = sandbox

    await session.write(
      'child.js',
      outdent`
          export default function Child() {
            return <p>Hello</p>;
          }
        `
    )

    await session.patch(
      'index.js',
      outdent`
          import Child from './child'

          export default function Index() {
            return (
              <main>
                <Child />
              </main>
            )
          }
        `
    )

    await browser.locator('p').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('p').first()).toHaveText('Hello', { timeout: 5_000 })

    await session.patch(
      'child.js',
      outdent`
          // hello
          export default function Child() {
            throw new Error('oops')
          }
        `
    )

    await expectRedbox(
      browser,
      `
     {
       "description": "oops",
       "environmentLabel": "Server",
       "label": "<FIXME-excluded-label>",
       "source": "child.js (3:9) @ Child
     > 3 |   throw new Error('oops')
         |         ^",
       "stack": [
         "Child child.js (3:9)",
         "Page app/server/page.js (3:10)",
       ],
     }
    `,

      // FIXME: `label` is flaking between "Runtime Error" and "Recoverable Error"
      { label: false }
    )

    // TODO-APP: re-enable when error recovery doesn't reload the page.
    /* const didNotReload = */ await session.patch(
      'child.js',
      outdent`
          export default function Child() {
            return <p>Hello</p>;
          }
        `
    )

    // TODO-APP: re-enable when error recovery doesn't reload the page.
    // expect(didNotReload).toBe(true)
    await session.waitForNoRedbox()
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('Hello')
  })

  test('client component can recover from a component error', async ({ browser }) => {
    const type = 'client'
    await using sandbox = await createSandbox(browser, next, undefined, '/' + type)
    const { session } = sandbox

    await session.write(
      'child.js',
      outdent`
          export default function Child() {
            return <p>Hello</p>;
          }
        `
    )

    await session.patch(
      'index.js',
      outdent`
          import Child from './child'

          export default function Index() {
            return (
              <main>
                <Child />
              </main>
            )
          }
        `
    )

    await browser.locator('p').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('p').first()).toHaveText('Hello', { timeout: 5_000 })

    await session.patch(
      'child.js',
      outdent`
          // hello
          export default function Child() {
            throw new Error('oops')
          }
        `
    )

    if (isTurbopack) {
      // TODO(veil): Possibly https://linear.app/vercel/issue/NDX-920/
      await expectRedbox(
        browser,
        `
       {
         "description": "oops",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "child.js (3:9) @ Child
       > 3 |   throw new Error('oops')
           |         ^",
         "stack": [
           "Child child.js (3:9)",
           "Index index.js (6:7)",
           "Page app/client/page.js (4:10)",
         ],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "oops",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "child.js (3:9) @ Child
       > 3 |   throw new Error('oops')
           |         ^",
         "stack": [
           "Child child.js (3:9)",
           "Index index.js (6:7)",
           "Page app/client/page.js (4:10)",
         ],
       }
      `
      )
    }

    // TODO-APP: re-enable when error recovery doesn't reload the page.
    /* const didNotReload = */ await session.patch(
      'child.js',
      outdent`
          export default function Child() {
            return <p>Hello</p>;
          }
        `
    )

    // TODO-APP: re-enable when error recovery doesn't reload the page.
    // expect(didNotReload).toBe(true)
    await session.waitForNoRedbox()
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('Hello')
  })
})
