// Ported from test/development/app-dir/source-mapping/source-mapping.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox } from '../../../../support/overlay.ts'
import { elementText, expectText } from '../element.util.ts'

// TODO(NAR-423): Migrate to Cache Components.
test.describe('source-mapping', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/source-mapping/source-mapping.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should work with server actions passed to client components', async ({ browser }) => {
    await openPage(browser, next, '/')

    expect(await elementText(browser, '#form-1 p')).toBe('initial')
    await browser.locator('#form-1 button').first().click()
    await expectText(browser, '#form-1 p', 'default exported arrow function expression')

    expect(await elementText(browser, '#form-2 p')).toBe('initial')
    await browser.locator('#form-2 button').first().click()
    await expectText(browser, '#form-2 p', 'default exported anonymous function expression')

    expect(await elementText(browser, '#form-3 p')).toBe('initial')
    await browser.locator('#form-3 button').first().click()
    await expectText(browser, '#form-3 p', 'default exported named function expression')

    expect(await elementText(browser, '#form-4 p')).toBe('initial')
    await browser.locator('#form-4 button').first().click()
    await expectText(browser, '#form-4 p', 'exported exported arrow function expression')

    expect(await elementText(browser, '#form-5 p')).toBe('initial')
    await browser.locator('#form-5 button').first().click()
    await expectText(browser, '#form-5 p', 'exported named function declaration')

    expect(await elementText(browser, '#form-6 p')).toBe('initial')
    await browser.locator('#form-6 button').first().click()
    await expectText(browser, '#form-6 p', 'exported anonymous function expression')

    expect(await elementText(browser, '#form-7 p')).toBe('initial')
    await browser.locator('#form-7 button').first().click()
    await expectText(browser, '#form-7 p', 'exported named function expression')

    expect(await elementText(browser, '#form-8 p')).toBe('initial')
    await browser.locator('#form-8 button').first().click()
    await expectText(browser, '#form-8 p', 'declarator arrow function expression')

    expect(await elementText(browser, '#form-9 p')).toBe('initial')
    await browser.locator('#form-9 button').first().click()
    await expectText(browser, '#form-9 p', 'function declaration')

    expect(await elementText(browser, '#form-10 p')).toBe('initial')
    await browser.locator('#form-10 button').first().click()
    await expectText(browser, '#form-10 p', 'arrow function expression')

    expect(await elementText(browser, '#form-11 p')).toBe('initial')
    await browser.locator('#form-11 button').first().click()
    await expectText(browser, '#form-11 p', 'anonymous function expression')

    expect(await elementText(browser, '#form-12 p')).toBe('initial')
    await browser.locator('#form-12 button').first().click()
    await expectText(browser, '#form-12 p', 'named function expression')
  })

  test('should work with server actions imported from client components', async ({ browser }) => {
    await openPage(browser, next, '/client')

    expect(await elementText(browser, '#form-1 p')).toBe('initial')
    await browser.locator('#form-1 button').first().click()
    await expectText(browser, '#form-1 p', 'default exported arrow function expression')

    expect(await elementText(browser, '#form-2 p')).toBe('initial')
    await browser.locator('#form-2 button').first().click()
    await expectText(browser, '#form-2 p', 'default exported anonymous function expression')

    expect(await elementText(browser, '#form-3 p')).toBe('initial')
    await browser.locator('#form-3 button').first().click()
    await expectText(browser, '#form-3 p', 'default exported named function expression')

    expect(await elementText(browser, '#form-4 p')).toBe('initial')
    await browser.locator('#form-4 button').first().click()
    await expectText(browser, '#form-4 p', 'exported exported arrow function expression')

    expect(await elementText(browser, '#form-5 p')).toBe('initial')
    await browser.locator('#form-5 button').first().click()
    await expectText(browser, '#form-5 p', 'exported named function declaration')

    expect(await elementText(browser, '#form-6 p')).toBe('initial')
    await browser.locator('#form-6 button').first().click()
    await expectText(browser, '#form-6 p', 'exported anonymous function expression')

    expect(await elementText(browser, '#form-7 p')).toBe('initial')
    await browser.locator('#form-7 button').first().click()
    await expectText(browser, '#form-7 p', 'exported named function expression')
  })

  test('should show an error when client functions are called from server components', async ({
    browser,
  }) => {
    await openPage(browser, next, '/server-client')

    await expectRedbox(
      browser,
      `
     {
       "description": "Attempted to call useClient() from the server but useClient is on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.",
       "environmentLabel": "Prerender",
       "label": "Runtime Error",
       "source": "app/server-client/page.js (5:12) @ Component
     > 5 |   useClient()
         |            ^",
       "stack": [
         "Component app/server-client/page.js (5:12)",
       ],
     }
    `
    )
  })
})
