// Ported from test/e2e/app-dir/not-found/conflict-route/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'

test.describe('app dir - not-found - conflict route', () => {
  for (const runtime of ['default', 'edge']) {
    test.describe(`with ${runtime} runtime`, () => {
      const next = createNextApp({
        source: 'test/e2e/app-dir/not-found/conflict-route/index.test.ts',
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

      test('should use the not-found page for non-matching routes', async ({ browser }) => {
        await openPage(browser, next, '/random-content')
        await expect(browser.locator('h1').first()).toContainText('This Is The Not Found Page')
        // should contain root layout content
        await expect(browser.locator('#layout-nav')).toHaveText('Navbar')
      })

      test('should allow to have a valid /not-found route', async () => {
        const html = await (await fetch(next.url + '/not-found')).text()
        expect(html).toContain('I am still a valid page')
      })
    })
  }
})
