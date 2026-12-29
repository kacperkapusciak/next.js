// Ported from test/e2e/basepath/query-hash.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('basePath query/hash handling', () => {
  const basePath = '/docs'
  const next = createNextApp({
    source: 'test/e2e/basepath/query-hash.test.ts',
    setup: {
      nextConfig: {
        basePath,
        onDemandEntries: {
          // Make sure entries are not getting disposed.
          maxInactiveAge: 1000 * 60 * 60,
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.each([
    { hash: '#hello?' },
    { hash: '#?' },
    { hash: '##' },
    { hash: '##?' },
    { hash: '##hello?' },
    { hash: '##hello' },
    { hash: '#hello?world' },
    { search: '?hello=world', hash: '#a', query: { hello: 'world' } },
    { search: '?hello', hash: '#a', query: { hello: '' } },
    { search: '?hello=', hash: '#a', query: { hello: '' } },
  ])(
    'is correct during query updating $hash $search',
    async ({ hash, search, query }, { browser }) => {
      await openPage(browser, next, `${basePath}${search || ''}${hash || ''}`)

      await expect
        .poll(
          () => browser.evaluate('window.next.router.isReady ? "ready" : "not ready"'),
          { timeout: 30_000 }
        )
        .toBe('ready')
      expect(await browser.evaluate('window.location.pathname')).toBe(basePath)
      expect(await browser.evaluate('window.location.search')).toBe(search || '')
      expect(await browser.evaluate('window.location.hash')).toBe(hash || '')
      expect(await browser.evaluate('next.router.pathname')).toBe('/')
      expect(
        JSON.parse(await browser.evaluate<string>('JSON.stringify(next.router.query)'))
      ).toEqual(query || {})
    }
  )

  test('should work with hash links', async ({ browser }) => {
    await openPage(browser, next, `${basePath}/hello`)
    await browser.locator('#hashlink').click()
    const url = new URL(await browser.evaluate(() => window.location.href))
    expect(url.pathname).toBe(`${basePath}/hello`)
    expect(url.hash).toBe('#hashlink')
  })
})
