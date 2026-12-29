// Ported from test/e2e/app-dir/rsc-basic/rsc-basic-external-browser-runtime.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('react@experimental - externalBrowserRuntime', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/rsc-basic/rsc-basic-external-browser-runtime.test.ts',
    setup: {
      overrideFiles: {
        'next.config.js': `
        module.exports = {
          experimental: {
            externalBrowserRuntime: true,
          }
        }
      `,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // React gates the Fizz external runtime behind `enableFizzExternalRuntime`,
  // which is only enabled in its experimental build. On the canary channel
  // `createRenderState` hardcodes `externalRuntimeScript: null`, so passing
  // `unstable_externalRuntimeSrc` would be a silent no-op. The flag therefore has
  // to opt into `react@experimental`, and this asserts that it does.
  test('should opt into the react@experimental channel when externalBrowserRuntime is enabled', async ({
    browser,
  }) => {
    const resPages$ = cheerio.load(await (await fetch(next.url + '/app-react')).text())
    const [ssrReact, ssrReactDOM, ssrClientReact, ssrClientReactDOM, ssrClientReactDOMServer] = [
      resPages$('#react').text(),
      resPages$('#react-dom').text(),
      resPages$('#client-react').text(),
      resPages$('#client-react-dom').text(),
      resPages$('#client-react-dom-server').text(),
    ]
    expect({
      ssrReact,
      ssrReactDOM,
      ssrClientReact,
      ssrClientReactDOM,
      ssrClientReactDOMServer,
    }).toEqual({
      ssrReact: expect.stringMatching('-experimental-'),
      ssrReactDOM: expect.stringMatching('-experimental-'),
      ssrClientReact: expect.stringMatching('-experimental-'),
      ssrClientReactDOM: expect.stringMatching('-experimental-'),
      ssrClientReactDOMServer: expect.stringMatching('-experimental-'),
    })

    await openPage(browser, next, '/app-react')
    const [
      browserReact,
      browserReactDOM,
      browserClientReact,
      browserClientReactDOM,
      browserClientReactDOMServer,
    ] = await browser.evaluate<string[]>(`
      [
        document.querySelector('#react').innerText,
        document.querySelector('#react-dom').innerText,
        document.querySelector('#client-react').innerText,
        document.querySelector('#client-react-dom').innerText,
        document.querySelector('#client-react-dom-server').innerText,
      ]
    `)
    expect({
      browserReact,
      browserReactDOM,
      browserClientReact,
      browserClientReactDOM,
      browserClientReactDOMServer,
    }).toEqual({
      browserReact: expect.stringMatching('-experimental-'),
      browserReactDOM: expect.stringMatching('-experimental-'),
      browserClientReact: expect.stringMatching('-experimental-'),
      browserClientReactDOM: expect.stringMatching('-experimental-'),
      browserClientReactDOMServer: expect.stringMatching('-experimental-'),
    })
  })
})
