// Ported from test/e2e/swc-plugins/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectRedbox } from '../../../support/overlay.ts'

test.describe('swcPlugins', () => {
  test.describe('supports swcPlugins', () => {
    const next = createNextApp({
      source: 'test/e2e/swc-plugins/index.test.ts',
      setup: {
        dependencies: {
          '@swc/plugin-react-remove-properties': '13.0.0',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('basic case', async () => {
      const html = await (await fetch(next.url + '/')).text()
      expect(html).toContain('Hello World')
      expect(html).not.toContain('data-custom-attribute')
    })
  })

  test.describe('incompatible plugin version', { skip: !isNextDev && 'dev only' }, () => {
    const next = createNextApp({
      source: 'test/e2e/swc-plugins/index.test.ts',
      setup: {
        dependencies: {
          '@swc/plugin-react-remove-properties': '7.0.2',
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('shows a redbox in dev', async ({ browser }) => {
      await openPage(browser, next, '/')

      if (next.isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Failed to execute SWC plugin",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./app/layout.js
         Error: Failed to execute SWC plugin
         An unexpected error occurred when executing an SWC EcmaScript transform plugin.
         This might be due to a version mismatch between the plugin and Next.js. https://plugins.swc.rs/ can help you find the correct plugin version to use.
         Failed to execute @swc/plugin-react-remove-properties
         Caused by:
             0: failed to deserialize \`swc_common::plugin::diagnostics::PluginCorePkgDiagnostics\`
             1: Mismatch { name: "array", found: 48 }",
           "stack": [],
         }
        `
        )
      } else {
        // TODO missing proper error with Webpack
        await expectRedbox(browser, `"Expected Redbox but found no visible one."`)
      }
    })
  })

  test.describe('invalid plugin name', { skip: !isNextDev && 'dev only' }, () => {
    const next = createNextApp({
      source: 'test/e2e/swc-plugins/index.test.ts',
      setup: {
        overrideFiles: {
          'next.config.js': `
module.exports = {
  experimental: {
    swcPlugins: [['@swc/plugin-nonexistent', {}]],
  },
}`,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('shows a redbox in dev', async ({ browser }) => {
      await openPage(browser, next, '/')

      if (next.isTurbopack) {
        await expectRedbox(
          browser,
          `
         {
           "description": "Module not found: Can't resolve '@swc/plugin-nonexistent'",
           "environmentLabel": null,
           "label": "Build Error",
           "source": "./
         Error: Module not found: Can't resolve '@swc/plugin-nonexistent'
         https://nextjs.org/docs/messages/module-not-found",
           "stack": [],
         }
        `
        )
      } else {
        // TODO missing proper error with Webpack
        await expectRedbox(browser, `"Expected Redbox but found no visible one."`)
      }
    })
  })
})
