// Ported from test/development/app-dir/error-overlay/async-client-component/async-client-component.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { expectCollapsedRedbox, overlay } from '../../../../../support/overlay.ts'

test.describe('app-dir - async-client-component', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/error-overlay/async-client-component/async-client-component.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('app router client component async module', async ({ browser }) => {
    await openPage(browser, next, '/client')

    // There is no stack since this error is issued from the owner
    // which is a Next.js Component.
    // Ideally, it would be issued from the async Component instead but that's
    // harder to implement.
    await expectCollapsedRedbox(
      browser,
      `
     [
       {
         "description": "<Page> is an async Client Component. Only Server Components can be async at the moment. This error is often caused by accidentally adding \`'use client'\` to a module that was originally written for the server.",
         "environmentLabel": null,
         "label": "Console Error",
         "source": null,
         "stack": [],
       },
       {
         "description": "A component was suspended by an uncached promise. Creating promises inside a Client Component or hook is not yet supported, except via a Suspense-compatible library or framework.",
         "environmentLabel": null,
         "label": "Console Error",
         "source": null,
         "stack": [],
       },
     ]
    `
    )
  })

  test('app router server component async module', async ({ browser }) => {
    await openPage(browser, next, '/server')

    await overlay(browser).waitForNoRedbox()

    await expect(browser.locator('#app-router-value')).toHaveText('hello')
  })
})
