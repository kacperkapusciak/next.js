// Ported from test/e2e/app-dir/conflicting-search-and-route-params/conflicting-search-and-route-params.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('conflicting-search-and-route-params', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/conflicting-search-and-route-params/conflicting-search-and-route-params.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should handle conflicting search and route params on page', async ({ browser }) => {
    await openPage(browser, next, '/render/123?id=456')

    await expect(browser.locator('#route-param')).toContainText('Route param id: 123')
    await expect(browser.locator('#search-param')).toContainText('Search param id: 456')
  })

  test('should handle conflicting search and route params on API route', async () => {
    // Test with route param "789" and search param "abc"
    const response = await fetch(next.url + '/api/789?id=abc')
    const data = await response.json()

    expect(data).toEqual({
      routeParam: '789',
      searchParam: 'abc',
    })
  })
})
