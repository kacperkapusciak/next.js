// Ported from test/e2e/src-dir-support/src-dir-support.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('Dynamic Routing with src dir', () => {
  const next = createNextApp({
    source: 'test/e2e/src-dir-support/src-dir-support.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test('should render normal route', async () => {
    const html = await render('/')
    expect(html).toMatch(/my blog/i)
  })

  test('should render another normal route', async () => {
    const html = await render('/another')
    expect(html).toMatch(/hello from another/)
  })

  test('should render dynamic page', async () => {
    const html = await render('/post-1')
    expect(html).toMatch(/this is.*?post-1/i)
  })

  test('should prioritize a non-dynamic page', async () => {
    const html = await render('/post-1/comments')
    expect(html).toMatch(/show comments for.*post-1.*here/i)
  })

  test('should render nested dynamic page', async () => {
    const html = await render('/post-1/comment-1')
    expect(html).toMatch(/i am.*comment-1.*on.*post-1/i)
  })

  test('should navigate to a dynamic page successfully', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#view-post-1').click()
    await browser.locator('p#post-1').waitFor()

    await expect(browser.locator('p#post-1')).toHaveText(/this is.*?post-1/i)
  })

  test('should navigate to a nested dynamic page successfully', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#view-post-1-comment-1').click()
    await browser.locator('p#comment-1').waitFor()

    await expect(browser.locator('p#comment-1')).toHaveText(/i am.*comment-1.*on.*post-1/i)
  })

  test('should pass params in getInitialProps during SSR', async () => {
    const html = await render('/post-1/cmnt-1')
    expect(html).toMatch(/gip.*post-1/i)
  })
})
