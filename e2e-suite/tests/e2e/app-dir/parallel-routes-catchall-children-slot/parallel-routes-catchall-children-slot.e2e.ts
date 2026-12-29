// Ported from test/e2e/app-dir/parallel-routes-catchall-children-slot/parallel-routes-catchall-children-slot.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('parallel-routes-catchall-children-slot', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/parallel-routes-catchall-children-slot/parallel-routes-catchall-children-slot.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should match the @children slot for a page before attempting to match the catchall', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#children')).toHaveText('Hello from @children/page')
    await expect(browser.locator('#slot')).toHaveText('@slot content')

    await openPage(browser, next, '/nested')

    await expect(browser.locator('#children')).toHaveText('Hello from nested @children page')
    await expect(browser.locator('#slot')).toHaveText('Default @slot')
  })
})
