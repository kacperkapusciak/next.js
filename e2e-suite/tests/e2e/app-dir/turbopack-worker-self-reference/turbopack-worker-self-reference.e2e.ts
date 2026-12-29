// Ported from test/e2e/app-dir/turbopack-worker-self-reference/turbopack-worker-self-reference.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { computedCss } from '../../../../support/page.ts'

const expected =
  'child:client-and-worker:worker-only:ping|parent:client-and-worker:worker-only:via-worker1'

test.describe('self-referencing web workers', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/turbopack-worker-self-reference/turbopack-worker-self-reference.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('reports only loaded JS chunk paths in the browser runtime', async ({ browser }) => {
    await openPage(browser, next, '/')
    // The page imports a stylesheet; make sure it is applied so the assertion
    // below shows CSS chunks are excluded rather than simply not loaded yet.
    await expect
      .poll(() => computedCss(browser, '#shared', 'color'), { timeout: 3_000 })
      .toBe('rgb(18, 52, 86)')
    await browser.locator('#inspect-chunks').click()
    const loadedChunkPaths = browser.locator('#loaded-chunk-paths')
    await loadedChunkPaths.waitFor({ timeout: 5_000 })
    const paths = (await loadedChunkPaths.textContent())!
    if (isTurbopack) {
      const entries = paths.split(',').filter(Boolean)
      expect(entries.length).toBeGreaterThan(0)
      expect(entries.filter((path) => !path.endsWith('.js'))).toEqual([])
    } else {
      expect(paths).toBe('unavailable')
    }
  })

  for (const [kind, button] of [
    ['co-located', '#inline'],
    ['separate module', '#separate'],
  ] as const) {
    test(`roundtrips through a self-spawning ${kind} worker`, async ({ browser }) => {
      await openPage(browser, next, '/')
      await expect(browser.locator('#shared')).toHaveText('client-and-worker')
      await expect(browser.locator('#response')).toHaveText('idle')

      await browser.locator(button).click()
      await expect(browser.locator('#response')).toHaveText(expected, { timeout: 3_000 })
    })
  }

  test('roundtrips through a nested worker spawned from an async chunk', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#async-nested').click()
    await expect(browser.locator('#response')).toHaveText(
      'nested:async-only:ping:async-only|parent:via-async',
      { timeout: 3_000 }
    )
  })

  // Both workers load the same async chunk, which spawns a nested worker using
  // a module that only the second worker imports. Created from the first
  // worker, the nested worker must still get that module.
  test.each([
    ['partial-w1', 'w1:partial-shared:partial-shared:nested:w2-only'],
    ['partial-w2', 'w2:partial-shared:w2-only:partial-shared:nested:w2-only'],
  ])(
    'roundtrips through a nested worker from an async chunk shared by workers (%s)',
    async (button, expected, { browser }) => {
      await openPage(browser, next, '/partial')
      await browser.locator(`#${button}`).click()
      await expect(browser.locator('#partial-response')).toHaveText(expected, { timeout: 3_000 })
    }
  )

  // A SharedWorker instance is identified by its URL, which carries the
  // worker's chunk list, so creators in different chunk groups must build the
  // same URL. Both creators here are pages: Chromium doesn't expose
  // `SharedWorker` inside dedicated workers, so a worker creator can't be
  // exercised in the browser. The snapshot test
  // `turbopack-tests/tests/snapshot/workers/shared-from-worker` pins the
  // chunk list for a module that creates the shared worker from both a page
  // and a worker.
  test('connects creators in different chunk groups to one SharedWorker', async ({ browser }) => {
    // Compile the frame's route first: in webpack dev, compiling it while
    // `/shared-a` is open reloads that page.
    await next.call<string>('render', '/shared-b')
    await openPage(browser, next, '/shared-a')
    await browser.locator('#connect-a').click()
    await expect(browser.locator('#shared-a')).toHaveText('client-and-worker:1', { timeout: 3_000 })

    await browser.locator('#show-frame').click()
    // The frame's route may still be compiling or hydrating (and may reload),
    // so look the frame up again and click until it connects (but only while
    // it hasn't, to connect exactly once).
    await expect(async () => {
      const contentFrame = browser.frameLocator('#frame-b')
      const counter = contentFrame.locator('#shared-b')
      await counter.waitFor({ timeout: 1_000 })
      const text = await counter.textContent()
      if (text === 'idle') {
        // The dev overlay can cover the button in the small frame.
        await browser.evaluate(() => {
          const frame = document.querySelector<HTMLIFrameElement>('#frame-b')!
          frame.contentDocument!.querySelector<HTMLElement>('#connect-b')!.click()
          return null
        })
      }
      expect(await counter.textContent()).toBe('client-and-worker:2')
    }).toPass({ timeout: 30_000, intervals: [2_000] })
    await expect(browser.locator('#shared-a')).toHaveText('client-and-worker:2', { timeout: 3_000 })
  })
})
