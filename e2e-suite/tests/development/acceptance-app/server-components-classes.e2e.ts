// Ported from test/development/acceptance-app/server-components-classes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { outdent } from 'outdent'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('Error Overlay for server components', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/server-components-classes.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('Class component used in Server Component', () => {
    test('should show error when React.PureComponent is rendered in external package', async ({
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
              module.exports = class extends React.PureComponent {
                render() {
                  return "Hello world"
                }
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
        'This might be caused by a React Class Component being rendered in a Server Component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'This might be caused by a React Class Component being rendered in a Server Component'
      )
    })

    test('should show error when Component is rendered in external package', async ({
      browser,
    }) => {
      await using _sandbox = await createSandbox(
        browser,
        next,
        new Map([
          [
            'node_modules/my-package/index.js',
            outdent`
              const { Component } = require('react')
              module.exports = class extends Component {
                render() {
                  return "Hello world"
                }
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
        'This might be caused by a React Class Component being rendered in a Server Component',
        { timeout: 30_000 }
      )

      expect(await next.get<string>('cliOutput')).toContain(
        'This might be caused by a React Class Component being rendered in a Server Component'
      )
    })
  })
})
