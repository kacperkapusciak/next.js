// Ported from test/production/app-dir/symbolic-links/symbolic-links.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('symbolic-links', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/symbolic-links/symbolic-links.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test('should render a route whose page is a file symlink', async ({ browser }) => {
    await openPage(browser, next, '/file-symlink')
    await expect(browser.locator('p').first()).toHaveText('hello from a file symlink')
  })

  test('should render a route that imports through a directory symlink', async () => {
    const html = await render('/directory-symlink')
    expect(html).toContain('hello from a directory symlink')
  })

  test('should render a route that imports through chained directory symlinks', async () => {
    const html = await render('/directory-symlink-chain')
    expect(html).toContain('hello from a directory symlink')
  })
})
