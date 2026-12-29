// Ported from test/development/acceptance-app/server-components-react-hooks.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('Error Overlay for server components', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/server-components-react-hooks.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('React component hooks called in Server Component', () => {
    test('should show error when React.<client-hook> is called', async ({ browser }) => {
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'app/page.js',
            outdent`
              import React from 'react'
              export default function Page() {
                const ref = React.useRef()
                return "Hello world"
              }
            `,
          ],
        ])
      )
      await browser.locator('#nextjs__container_errors_desc').first().waitFor({ timeout: 30_000 })
      await expect(browser.locator('#nextjs__container_errors_desc').first()).toContainText(
        'useRef only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'useRef only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component'
      )
    })

    test('should show error when React.experiment_useOptimistic is called', async ({ browser }) => {
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'app/page.js',
            outdent`
              import React from 'react'
              export default function Page() {
                const optimistic = React.experimental_useOptimistic()
                return "Hello world"
              }
            `,
          ],
        ])
      )
      await browser.locator('#nextjs__container_errors_desc').first().waitFor({ timeout: 30_000 })
      await expect(browser.locator('#nextjs__container_errors_desc').first()).toContainText(
        'experimental_useOptimistic only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'experimental_useOptimistic only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component'
      )
    })

    test('should show error when React.experiment_useOptimistic is renamed in destructuring', async ({
      browser,
    }) => {
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'app/page.js',
            outdent`
              import { experimental_useOptimistic as useOptimistic } from 'react'
              export default function Page() {
                const optimistic = useOptimistic()
                return "Hello world"
              }
            `,
          ],
        ])
      )
      await expect
        .poll(() => browser.evaluate(() => document.documentElement.innerHTML), { timeout: 30_000 })
        .toContain('experimental_useOptimistic')

      expect(await next.get<string>('cliOutput')).toContain('experimental_useOptimistic')
    })

    test('should show error when React.<client-hook> is called in external package', async ({
      browser,
    }) => {
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'node_modules/my-package/index.js',
            outdent`
              const React = require('react')
              module.exports = function Component() {
                const [state, useState] = React.useState()
                return "Hello world"
              }
            `,
          ],
          [
            'node_modules/my-package/package.json',
            outdent`
              {
                "name": "my-package",
                "version": "0.0.1"
              }
            `,
          ],
          [
            'app/page.js',
            outdent`
              import Component from 'my-package'
              export default function Page() {
                return <Component />
              }
            `,
          ],
        ])
      )
      await browser.locator('#nextjs__container_errors_desc').first().waitFor({ timeout: 30_000 })
      await expect(browser.locator('#nextjs__container_errors_desc').first()).toContainText(
        'useState only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'useState only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component'
      )
    })

    test('should show error when React client hook is called in external package', async ({
      browser,
    }) => {
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'node_modules/my-package/index.js',
            outdent`
              const { useEffect } = require('react')
              module.exports = function Component() {
                useEffect(() => {}, [])
                return "Hello world"
              }
            `,
          ],
          [
            'node_modules/my-package/package.json',
            outdent`
              {
                "name": "my-package",
                "version": "0.0.1"
              }
            `,
          ],
          [
            'app/page.js',
            outdent`
              import Component from 'my-package'
              export default function Page() {
                return <Component />
              }
            `,
          ],
        ])
      )
      await browser.locator('#nextjs__container_errors_desc').first().waitFor({ timeout: 30_000 })
      await expect(browser.locator('#nextjs__container_errors_desc').first()).toContainText(
        'useEffect only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'useEffect only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/react-client-hook-in-server-component'
      )
    })
  })
})
