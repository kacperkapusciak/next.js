// Ported from test/e2e/react-current-version/react-current-version.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const isReact18 = Boolean(process.env.NEXT_TEST_REACT_VERSION?.startsWith('18'))

test.describe('react-current-version', () => {
  test.describe('Basics', () => {
    const next = createNextApp({
      source: 'test/e2e/react-current-version/react-current-version.test.ts',
      setup: { files: fileRef('app') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    const render = async (path: string) => (await fetch(next.url + path)).text()

    test('should only render once in SSR', async () => {
      await render('/')
      const cliOutput = await next.get<string>('cliOutput')
      expect([...cliOutput.matchAll(/__render__/g)].length).toBe(1)
    })

    test('no warnings for image related link props', async () => {
      await render('/')
      const cliOutput = await next.get<string>('cliOutput')
      expect(cliOutput).not.toContain('Warning: Invalid DOM property')
      expect(cliOutput).not.toContain('Warning: React does not recognize')
    })

    test('hydrates correctly for normal page', async ({ browser }) => {
      await openPage(browser, next, '/')
      expect(await browser.evaluate('window.didHydrate')).toBe(true)
      await expect(browser.locator('#react-dom-version')).toHaveText(isReact18 ? /^18\./ : /^19\./)
    })

    test('useId() values should match on hydration', async ({ browser }) => {
      const $ = cheerio.load(await render('/use-id'))
      const ssrId = $('#id').text()

      await openPage(browser, next, '/use-id')
      const csrId = await browser.evaluate('document.getElementById("id").innerText')

      expect(ssrId).toEqual(csrId)
    })

    test('should contain dynamicIds in next data for dynamic imports', async () => {
      async function expectToContainPreload(page: string) {
        const $ = cheerio.load(await render(`/${page}`))
        const { dynamicIds } = JSON.parse($('#__NEXT_DATA__').html()!)

        if (isNextDev) {
          expect(
            dynamicIds.find((id: string) =>
              next.isTurbopack
                ? id.endsWith('components/foo.js [client] (ecmascript, next/dynamic entry)')
                : id === `pages/${page}.js -> ../components/foo`
            )
          ).toBeTruthy()
        } else {
          expect(dynamicIds.length).toBe(1)
        }
      }
      await expectToContainPreload('dynamic')
    })
  })
})
