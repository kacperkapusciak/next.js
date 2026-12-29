// Ported from test/development/watch-polling/watch-polling.test.ts
// Sandbox: fresh
import { utimes, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const POLL_INTERVAL_MS = 500

test.describe('watch polling', () => {
  const next = createNextApp({
    source: 'test/development/watch-polling/watch-polling.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function writePage(content: string, mtimeMs: number) {
    const pagePath = path.join(next.testDir, 'pages/index.tsx')
    await writeFile(pagePath, `export default function Page() { return <p>${content}</p> }`)
    const mtime = new Date(mtimeMs)
    await utimes(pagePath, mtime, mtime)
  }

  test('detects subsecond changes while polling', async ({ browser }) => {
    await openPage(browser, next, '/')
    const text = browser.locator('p').first()
    await expect(text).toHaveText('initial')

    // PollWatcher used to truncate mtimes to whole seconds. Pin two updates to
    // the same future second so this test fails unless their subsecond parts
    // are preserved. The first update is observed before the second is made,
    // ensuring both watcher events are required.
    const sameSecond = Math.ceil(Date.now() / 1000) * 1000 + 10_000

    await writePage('first update', sameSecond + 100)
    await expect(text).toHaveText('first update', { timeout: POLL_INTERVAL_MS * 20 })

    await writePage('second update', sameSecond + 200)
    await expect(text).toHaveText('second update', { timeout: POLL_INTERVAL_MS * 20 })
  })
})
