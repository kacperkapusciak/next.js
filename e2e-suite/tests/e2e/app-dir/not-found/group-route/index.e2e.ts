// Ported from test/e2e/app-dir/not-found/group-route/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('app dir - not-found - group route', () => {
  for (const runtime of ['default', 'edge']) {
    test.describe(`with ${runtime} runtime`, () => {
      const next = createNextApp({
        source: 'test/e2e/app-dir/not-found/group-route/index.test.ts',
        setup: {
          files: {
            app: fileRef('app'),
            ...(runtime === 'edge' && {
              'app/layout.js': fileRef('edge-layout.js'),
            }),
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should use the not-found page under group routes', async ({ browser }) => {
        await openPage(browser, next, '/blog')
        await expect(browser.locator('h1')).toContainText('Group Layout')
        await expect(browser.locator('#not-found')).toContainText('Not found!')
      })
    })
  }
})
