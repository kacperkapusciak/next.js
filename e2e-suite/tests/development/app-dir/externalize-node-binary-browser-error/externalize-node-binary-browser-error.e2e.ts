// Ported from test/development/app-dir/externalize-node-binary-browser-error/externalize-node-binary-browser-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot, overlay } from '../../../../support/overlay.ts'

test.describe(
  'externalize-node-binary-browser-error',
  { skip: 'FIXME: er-enable when we have a better implementation of node binary resolving' },
  () => {
    const next = createNextApp({
      source:
        'test/development/app-dir/externalize-node-binary-browser-error/externalize-node-binary-browser-error.test.ts',
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should error when import node binary on browser side', async ({ browser }) => {
      await openPage(browser, next, '/')
      await overlay(browser).waitForRedbox()
      const redbox = {
        description: await overlay(browser).getRedboxDescription(),
        source: await overlay(browser).getRedboxSource(),
      }

      expect(redbox.description).toBe('Failed to compile')
      await expectInlineSnapshot(
        redbox.source,
        `
        "./node_modules/foo-browser-import-binary/binary.node
        Error: Node.js binary module ./node_modules/foo-browser-import-binary/binary.node is not supported in the browser. Please only use the module on server side"
      `
      )
    })
  }
)
