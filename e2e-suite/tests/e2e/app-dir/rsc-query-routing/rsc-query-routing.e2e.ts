// Ported from test/e2e/app-dir/rsc-query-routing/rsc-query-routing.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { livePage } from '../../../../support/live-page.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { element } from '../element.util.ts'

test.describe('rsc-query-routing', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/rsc-query-routing/rsc-query-routing.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should contain rsc query in rsc request when redirect the page', async ({ browser }) => {
    await openPage(browser, next, '/redirect')

    const rscRequestUrls: string[] = []
    livePage().on('request', (req) => {
      if (req.url().includes('?_rsc=')) {
        rscRequestUrls.push(req.url())
      }
    })

    // Click redirect link
    const link = await element(browser, 'a')
    await link.click()

    // Wait for the page load to be completed
    await expect(await element(browser, 'h1')).toHaveText('Redirect Dest', { timeout: 3_000 })

    // The redirect source and dest urls should both contain the rsc query
    expect(rscRequestUrls[0]).toContain('/redirect/source')
    expect(rscRequestUrls[1]).toContain('/redirect/dest')
  })

  test('should contain rsc query in rsc request when rewrite the page', async ({ browser }) => {
    await openPage(browser, next, '/rewrite')

    const rscRequestUrls: string[] = []
    livePage().on('request', (req) => {
      if (req.url().includes('?_rsc=')) {
        rscRequestUrls.push(req.url())
      }
    })

    // Click redirect link
    const link = await element(browser, 'a')
    await link.click()

    // Wait for the page load to be completed
    await expect(await element(browser, 'h1')).toHaveText('Rewrite Dest', { timeout: 3_000 })

    // The rewrite source url should contain the rsc query
    expect(rscRequestUrls[0]).toContain('/rewrite/source')
  })
})
