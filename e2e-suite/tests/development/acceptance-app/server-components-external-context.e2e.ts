// Ported from test/development/acceptance-app/server-components-external-context.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('Error Overlay for server components', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/server-components-external-context.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('createContext called in Server Component', () => {
    test('should show error when React.createContext is called in external package', async ({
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
              module.exports = React.createContext()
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
              import Context from 'my-package'
              export default function Page() {
                return (
                  <>
                      <Context.Provider value="hello">
                          <h1>Page</h1>
                      </Context.Provider>
                  </>
                )
              }
            `,
          ],
        ])
      )
      await browser.locator('#nextjs__container_errors_desc').first().waitFor({ timeout: 30_000 })
      await expect(browser.locator('#nextjs__container_errors_desc').first()).toContainText(
        'createContext only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/context-in-server-component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'createContext only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/context-in-server-component'
      )
    })

    test('should show error when createContext is called in external package', async ({
      browser,
    }) => {
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'node_modules/my-package/index.js',
            outdent`
              const { createContext } = require('react')
              module.exports = createContext()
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
              import Context from 'my-package'
              export default function Page() {
                return (
                  <>
                      <Context.Provider value="hello">
                          <h1>Page</h1>
                      </Context.Provider>
                  </>
                )
              }
            `,
          ],
        ])
      )
      await browser.locator('#nextjs__container_errors_desc').first().waitFor({ timeout: 30_000 })
      await expect(browser.locator('#nextjs__container_errors_desc').first()).toContainText(
        'createContext only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/context-in-server-component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'createContext only works in Client Components. Add the "use client" directive at the top of the file to use it. Read more: https://nextjs.org/docs/messages/context-in-server-component'
      )
    })
  })
})
