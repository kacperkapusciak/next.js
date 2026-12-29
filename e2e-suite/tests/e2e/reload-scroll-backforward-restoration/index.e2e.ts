// Ported from test/e2e/reload-scroll-backforward-restoration/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const scrollToLink = (browser: Browser) =>
  browser.evaluate(() => {
    document.querySelector('#link')!.scrollIntoView()
    return null
  })

const readScrollPosition = async (browser: Browser) => ({
  x: Math.floor(await browser.evaluate(() => window.scrollX)),
  y: Math.floor(await browser.evaluate(() => window.scrollY)),
})

const expectScrollPosition = (browser: Browser, expected: { x: number; y: number }) =>
  expect
    .poll(() => readScrollPosition(browser), { timeout: 30_000, intervals: [1000] })
    .toEqual(expected)

test.describe('reload-scroll-back-restoration', () => {
  const next = createNextApp({
    source: 'test/e2e/reload-scroll-backforward-restoration/index.test.ts',
    setup: {
      files: {
        pages: fileRef('pages'),
        'next.config.js': fileRef('next.config.js'),
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should restore the scroll position on navigating back', async ({ browser }) => {
    await openPage(browser, next, '/0')
    await browser.locator('[data-router-ready="true"]').waitFor()
    await scrollToLink(browser)

    // check browser restoration setting
    const scrollRestoration = await browser.evaluate(() => window.history.scrollRestoration)
    expect(scrollRestoration).toBe('manual')

    const scrollPositionMemories: Array<{ x: number; y: number }> = []
    scrollPositionMemories.push(await readScrollPosition(browser))

    // check initial value
    expect(scrollPositionMemories[0].x).not.toBe(0)
    expect(scrollPositionMemories[0].y).not.toBe(0)

    await browser.evaluate(`window.next.router.push('/1')`)
    await scrollToLink(browser)
    scrollPositionMemories.push(await readScrollPosition(browser))
    await browser.evaluate(`window.next.router.push('/2')`)

    // check restore value on history index: 1
    await browser.back()
    await browser.locator('[data-completed-url="/1"]').waitFor()

    await expectScrollPosition(browser, scrollPositionMemories[1])

    await browser.reload()
    await browser.locator('[data-router-ready="true"]').waitFor()

    // check restore value on history index: 0
    await browser.back()
    await browser.locator('[data-completed-url="/0"]').waitFor()

    await expectScrollPosition(browser, scrollPositionMemories[0])
  })

  test('should restore the scroll position on navigating forward', async ({ browser }) => {
    await openPage(browser, next, '/0')
    await browser.locator('[data-router-ready="true"]').waitFor()
    await scrollToLink(browser)

    // check browser restoration setting
    const scrollRestoration = await browser.evaluate(() => window.history.scrollRestoration)
    expect(scrollRestoration).toBe('manual')

    const scrollPositionMemories: Array<{ x: number; y: number }> = []
    scrollPositionMemories.push(await readScrollPosition(browser))

    // check initial value
    expect(scrollPositionMemories[0].x).not.toBe(0)
    expect(scrollPositionMemories[0].y).not.toBe(0)

    await browser.evaluate(`window.next.router.push('/1')`)
    await scrollToLink(browser)
    scrollPositionMemories.push(await readScrollPosition(browser))
    await browser.evaluate(`window.next.router.push('/2')`)
    await scrollToLink(browser)
    scrollPositionMemories.push(await readScrollPosition(browser))

    // check restore value on history index: 1
    await browser.back()
    await browser.locator('[data-completed-url="/1"]').waitFor()
    await browser.back()
    await browser.locator('[data-completed-url="/0"]').waitFor()
    await browser.forward()
    await browser.locator('[data-completed-url="/1"]').waitFor()

    await expectScrollPosition(browser, scrollPositionMemories[1])

    await browser.reload()
    await browser.locator('[data-router-ready="true"]').waitFor()

    // check restore value on history index: 2
    await browser.forward()
    await browser.locator('[data-completed-url="/2"]').waitFor()

    await expectScrollPosition(browser, scrollPositionMemories[2])
  })
})
