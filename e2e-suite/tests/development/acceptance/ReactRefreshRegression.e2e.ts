// Ported from test/development/acceptance/ReactRefreshRegression.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { createSandbox, expectRedbox, overlay } from '../../../support/overlay.ts'

const isRspack = Boolean(process.env.NEXT_RSPACK)

test.describe('ReactRefreshRegression', () => {
  const next = createNextApp({
    source: 'test/development/acceptance/ReactRefreshRegression.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
      dependencies: {
        'styled-components': '6.1.16',
        '@next/mdx': 'workspace:*',
        '@mdx-js/loader': '2.2.1',
        '@mdx-js/react': '2.2.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // https://github.com/vercel/next.js/issues/13978
  test('can fast refresh a page with getStaticProps', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'pages/index.js',
      `
        import { useCallback, useState } from 'react'

        export function getStaticProps() {
          return { props: { } }
        }

        export default function Index() {
          const [count, setCount] = useState(0)
          const increment = useCallback(() => setCount(c => c + 1), [setCount])
          return (
            <main>
              <p>{count}</p>
              <button onClick={increment}>Increment</button>
            </main>
          )
        }
      `
    )

    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('0')
    await session.evaluate(() => document.querySelector<HTMLElement>('button')!.click())
    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('1')

    await session.patch(
      'pages/index.js',
      `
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

    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('Count: 1')
    await session.evaluate(() => document.querySelector<HTMLElement>('button')!.click())
    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('Count: 2')
  })

  // https://github.com/vercel/next.js/issues/13978
  test('can fast refresh a page with getServerSideProps', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'pages/index.js',
      `
        import { useCallback, useState } from 'react'

        export function getServerSideProps() {
          return { props: { } }
        }

        export default function Index() {
          const [count, setCount] = useState(0)
          const increment = useCallback(() => setCount(c => c + 1), [setCount])
          return (
            <main>
              <p>{count}</p>
              <button onClick={increment}>Increment</button>
            </main>
          )
        }
      `
    )

    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('0')
    await session.evaluate(() => document.querySelector<HTMLElement>('button')!.click())
    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('1')

    await session.patch(
      'pages/index.js',
      `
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

    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('Count: 1')
    await session.evaluate(() => document.querySelector<HTMLElement>('button')!.click())
    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('Count: 2')
  })

  // https://github.com/vercel/next.js/issues/13978
  test('can fast refresh a page with config', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'pages/index.js',
      `
        import { useCallback, useState } from 'react'

        export const config = {}

        export default function Index() {
          const [count, setCount] = useState(0)
          const increment = useCallback(() => setCount(c => c + 1), [setCount])
          return (
            <main>
              <p>{count}</p>
              <button onClick={increment}>Increment</button>
            </main>
          )
        }
      `
    )

    await expect
      .poll(() => session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('0')

    await session.evaluate(() => document.querySelector<HTMLElement>('button')!.click())
    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('1')

    await session.patch(
      'pages/index.js',
      `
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

    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('Count: 1')
    await session.evaluate(() => document.querySelector<HTMLElement>('button')!.click())
    expect(
      await session.evaluate(() => document.querySelector<HTMLElement>('p')!.textContent)
    ).toBe('Count: 2')
  })

  // https://github.com/vercel/next.js/issues/11504
  test('shows an overlay for a server-side error', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'pages/index.js',
      `export default function () { throw new Error('pre boom'); }`
    )

    const didNotReload = await session.patch(
      'pages/index.js',
      `export default function () { throw new Error('boom'); }`
    )
    expect(didNotReload).toBe(false)

    if (isTurbopack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "boom",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/index.js (1:36) @ {default export}
       > 1 | export default function () { throw new Error('boom'); }
           |                                    ^",
         "stack": [
           "{default export} pages/index.js (1:36)",
         ],
       }
      `
      )
    } else if (isRspack) {
      await expectRedbox(
        browser,
        `
       {
         "description": "boom",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/index.js (1:36) @ __rspack_default_export
       > 1 | export default function () { throw new Error('boom'); }
           |                                    ^",
         "stack": [
           "__rspack_default_export pages/index.js (1:36)",
         ],
       }
      `
      )
    } else {
      await expectRedbox(
        browser,
        `
       {
         "description": "boom",
         "environmentLabel": null,
         "label": "Runtime Error",
         "source": "pages/index.js (1:36) @ default
       > 1 | export default function () { throw new Error('boom'); }
           |                                    ^",
         "stack": [
           "default pages/index.js (1:36)",
         ],
       }
      `
      )
    }
  })
})
