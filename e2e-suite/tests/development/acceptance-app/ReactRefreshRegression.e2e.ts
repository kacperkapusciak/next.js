// Ported from test/development/acceptance-app/ReactRefreshRegression.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('ReactRefreshRegression app', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/ReactRefreshRegression.test.ts',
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

  // https://github.com/vercel/next.js/issues/12422
  // TODO-APP: port to app directory
  test(
    'styled-components hydration mismatch',
    { skip: 'TODO-APP: port to app directory' },
    async ({ browser }) => {
      const files = new Map()
      files.set(
        'pages/_document.js',
        outdent`
        import Document from 'next/document'
        import { ServerStyleSheet } from 'styled-components'

        export default class MyDocument extends Document {
          static async getInitialProps(ctx) {
            const sheet = new ServerStyleSheet()
            const originalRenderPage = ctx.renderPage

            try {
              ctx.renderPage = () =>
                originalRenderPage({
                  enhanceApp: App => props => sheet.collectStyles(<App {...props} />),
                })

              const initialProps = await Document.getInitialProps(ctx)
              return {
                ...initialProps,
                styles: (
                  <>
                    {initialProps.styles}
                    {sheet.getStyleElement()}
                  </>
                ),
              }
            } finally {
              sheet.seal()
            }
          }
        }
      `
      )

      await using sandbox = await createSandbox(browser, next, files)
      const { session } = sandbox

      // We start here.
      await session.patch(
        'index.js',
        outdent`
        import React from 'react'
        import styled from 'styled-components'

        const Title = styled.h1\`
          color: red;
          font-size: 50px;
        \`

        export default () => <Title>My page</Title>
      `
      )

      // Verify no hydration mismatch:
      await session.waitForNoRedbox()
    }
  )

  // https://github.com/vercel/next.js/issues/13978
  test('can fast refresh a page with static generation', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'app/page.js',
      outdent`
        'use client'
        import { useCallback, useState } from 'react'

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

    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('0')
    await session.evaluate(() => document.querySelector('button')!.click())
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('1')

    await session.patch(
      'app/page.js',
      outdent`
        'use client'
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

    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('Count: 1')
    await session.evaluate(() => document.querySelector('button')!.click())
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('Count: 2')
  })

  // https://github.com/vercel/next.js/issues/13978
  test('can fast refresh a page with dynamic rendering', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'app/page.js',
      outdent`
        export const revalidate = 0

        import Component from '../index'
        export default function Page() {
          return <Component />
        }
      `
    )
    await session.patch(
      'index.js',
      outdent`
        'use client'
        import { useCallback, useState } from 'react'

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
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('0')

    await session.evaluate(() => document.querySelector('button')!.click())

    await expect
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('1')

    await session.patch(
      'index.js',
      outdent`
        'use client'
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

    await expect
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('Count: 1')

    await session.evaluate(() => document.querySelector('button')!.click())

    await expect
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('Count: 2')
  })

  // https://github.com/vercel/next.js/issues/13978
  test('can fast refresh a page with config', async ({ browser }) => {
    await using sandbox = await createSandbox(browser, next)
    const { session } = sandbox

    await session.patch(
      'app/page.js',
      outdent`
        export const config = {}

        import Component from '../index'
        export default function Page() {
          return <Component />
        }
      `
    )

    await session.patch(
      'index.js',
      outdent`
        'use client'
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
      .poll(() => session.evaluate(() => document.querySelector('p')!.textContent), {
        timeout: 30_000,
      })
      .toBe('0')

    await session.evaluate(() => document.querySelector('button')!.click())
    expect(await session.evaluate(() => document.querySelector('p')!.textContent)).toBe('1')
  })

  // https://github.com/vercel/next.js/issues/13574
  test('custom loader mdx should have Fast Refresh enabled', async ({ browser }) => {
    const files = new Map()
    files.set(
      'next.config.js',
      outdent`
        const withMDX = require("@next/mdx")({
          extension: /\\.mdx?$/,
        });
        module.exports = withMDX({
          pageExtensions: ["js", "mdx"],
        });
      `
    )
    files.set('app/content.mdx', `Hello World!`)
    files.set(
      'app/page.js',
      outdent`
        'use client'
        import MDX from './content.mdx'
        export default function Page() {
          return <div id="content"><MDX /></div>
        }
      `
    )

    await using sandbox = await createSandbox(browser, next, files)
    const { session } = sandbox

    expect(await session.evaluate(() => document.querySelector('#content')!.textContent)).toBe(
      'Hello World!'
    )

    let didNotReload = await session.patch('app/content.mdx', `Hello Foo!`)
    expect(didNotReload).toBe(true)
    await session.waitForNoRedbox()
    expect(await session.evaluate(() => document.querySelector('#content')!.textContent)).toBe(
      'Hello Foo!'
    )

    didNotReload = await session.patch('app/content.mdx', `Hello Bar!`)
    expect(didNotReload).toBe(true)
    await session.waitForNoRedbox()
    expect(await session.evaluate(() => document.querySelector('#content')!.textContent)).toBe(
      'Hello Bar!'
    )
  })
})
