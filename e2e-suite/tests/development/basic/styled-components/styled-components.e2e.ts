// Ported from test/development/basic/styled-components/styled-components.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../../support/open.ts'

test.describe('styled-components SWC transform', () => {
  const next = createNextApp({
    source: 'test/development/basic/styled-components/styled-components.test.ts',
    setup: {
      dependencies: {
        'styled-components': '6.1.16',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function matchLogs$(browser: Browser) {
    let foundLog = false

    const logs = await browserLogs(browser)

    logs.forEach((log) => {
      if (log.message.includes('Warning: Prop `%s` did not match.')) {
        foundLog = true
      }
    })
    return foundLog
  }

  test('should not have hydration mismatch with styled-components transform enabled', async ({
    browser,
  }) => {
    await openPage(browser, next, '/', { recordLogs: true })

    // Compile /_error
    await fetch(next.url + '/404')

    // Try 4 times to be sure there is no mismatch
    expect(await matchLogs$(browser)).toBe(false)
    await browser.reload()
    expect(await matchLogs$(browser)).toBe(false)
    await browser.reload()
    expect(await matchLogs$(browser)).toBe(false)
    await browser.reload()
    expect(await matchLogs$(browser)).toBe(false)
  })

  test('should render the page with correct styles', async ({ browser }) => {
    await openPage(browser, next, '/')

    expect(
      await browser.evaluate(`window.getComputedStyle(document.querySelector('#btn')).color`)
    ).toBe('rgb(255, 255, 255)')
    expect(
      await browser.evaluate(`window.getComputedStyle(document.querySelector('#wrap-div')).color`)
    ).toBe('rgb(0, 0, 0)')
  })

  test('should enable the display name transform by default', async () => {
    // make sure the index chunk gets generated
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toContain('pages__Button')
  })

  test('should contain styles in initial HTML', async () => {
    const html = await (await fetch(next.url + '/')).text()
    expect(html).toContain('background:transparent')
    expect(html).toContain('color:white')
  })

  test('should only render once on the server per request', async () => {
    const outputs: string[] = []
    await next.call('on', 'stdout', (output: string) => {
      outputs.push(output)
    })
    await (await fetch(next.url + '/')).text()
    // The host's reply comes after the output events it sent before.
    await next.get('cliOutput')
    expect(outputs.filter((output) => output.trim() === '__render__').length).toBe(1)
  })
})
