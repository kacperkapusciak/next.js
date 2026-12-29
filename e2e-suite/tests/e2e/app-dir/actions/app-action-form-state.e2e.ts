// Ported from test/e2e/app-dir/actions/app-action-form-state.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir action useActionState', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/actions/app-action-form-state.test.ts',
    setup: {
      overrideFiles: process.env.TEST_NODE_MIDDLEWARE
        ? { 'middleware.js': fileRef('middleware-node.js') }
        : {},
      dependencies: {
        nanoid: '4.0.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should support submitting form state with JS', async ({ browser }) => {
    await openPage(browser, next, '/client/form-state')

    await browser.evaluate(`document.getElementById('name-input').value = 'test'`)
    await browser.locator('#submit-form').click()

    await expect(browser.locator('#form-state')).toHaveText('initial-state:test')
  })

  test('should support submitting form state without JS', async ({ browser }) => {
    await openPage(browser, next, '/client/form-state', { disableJavaScript: true })

    await browser.evaluate(`document.getElementById('name-input').value = 'test'`)
    await browser.locator('#submit-form').click()

    // It should inline the form state into HTML so it can still be hydrated.
    await expect(browser.locator('#form-state')).toHaveText('initial-state:test')
  })

  test('should support hydrating the app from progressively enhanced form request', async ({ browser }) => {
    await openPage(browser, next, '/client/form-state')

    // Simulate a progressively enhanced form request
    await browser.evaluate(`document.getElementById('name-input').value = 'test'`)
    await browser.evaluate(`document.getElementById('form-state-form').submit()`)

    await expect(browser.locator('#form-state')).toHaveText('initial-state:test')

    // Should hydrate successfully
    await expect(browser.locator('#hydrated')).toHaveText('hydrated')
  })

  test('should send the action to the provided permalink with form state when JS disabled', async ({ browser }) => {
    await openPage(browser, next, '/client/form-state/page-2', { disableJavaScript: true })

    // Simulate a progressively enhanced form request
    await browser.evaluate(`document.getElementById('name-input').value = 'test-permalink'`)
    await browser.evaluate(`document.getElementById('form-state-form').submit()`)

    await expect(browser.locator('#form-state')).toHaveText('initial-state:test-permalink')
  })
})
