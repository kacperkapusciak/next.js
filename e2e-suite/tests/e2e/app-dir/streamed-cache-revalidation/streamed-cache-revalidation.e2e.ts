// Ported from test/e2e/app-dir/streamed-cache-revalidation/streamed-cache-revalidation.test.ts
import { randomUUID } from 'node:crypto'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('streamed cache revalidation', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/streamed-cache-revalidation/streamed-cache-revalidation.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function readValue(key: string): Promise<string> {
    const response = await fetch(next.url + '/value/' + key)
    expect(response.status).toBe(200)
    return response.json()
  }
  async function prime(key: string) {
    const value = await readValue(key)
    expect(await readValue(key)).toBe(value)
    return value
  }

  test('invalidates a cached value from a streamed action that skips rendering', async ({
    browser,
  }) => {
    const key = randomUUID()
    const value = await prime(key)
    await openPage(browser, next, '/action/' + key)
    await browser.locator('#action').click()
    await expect(browser.locator('#action')).toHaveText('finished', { timeout: 3_000 })
    await expect.poll(() => readValue(key), { timeout: 3_000 }).not.toBe(value)
  })

  test('applies a tag invalidation queued during response streaming', async () => {
    const key = randomUUID()
    const value = await prime(key)
    const response = await fetch(next.url + '/stream?key=' + key, { method: 'POST' })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/event-stream')
    expect(await response.text()).toBe('started\ninvalidated\n')
    await expect.poll(() => readValue(key), { timeout: 3_000 }).not.toBe(value)
  })
})
