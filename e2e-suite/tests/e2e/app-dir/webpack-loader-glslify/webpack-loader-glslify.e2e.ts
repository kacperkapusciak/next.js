// Ported from test/e2e/app-dir/webpack-loader-glslify/webpack-loader-glslify.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Unlike `toHaveText`, keeps the line breaks of the shader source.
async function innerText(browser: Browser, selector: string) {
  await browser.locator(selector).waitFor({ timeout: 5000 })
  return browser.evaluate(
    (selector: string) => document.querySelector<HTMLElement>(selector)!.innerText,
    selector
  )
}

test.describe('webpack-loader-glslify', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/webpack-loader-glslify/webpack-loader-glslify.test.ts',
    setup: {
      dependencies: {
        'glslify-loader': '2.0.0',
        'raw-loader': '4.0.2',
        sass: '1.54.0',
      },
      env: {
        // Reuse one loader worker across the shader and stylesheet transforms.
        TURBO_TASKS_AVAILABLE_PARALLELISM: '1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) =>
    cheerio.load(await (await fetch(next.url + path)).text())

  test('keeps shader and stylesheet results separate when reusing a loader worker', async ({
    browser,
  }) => {
    // Compile in this order in dev so the stylesheet cannot be consumed as the
    // next shader's loader result after a dependency-tracking failure.
    const vertexResponse = await fetch(next.url + '/vertex')
    const stylesheetResponse = await fetch(next.url + '/stylesheet')
    const fragmentResponse = await fetch(next.url + '/fragment')
    expect(fragmentResponse.status).toBe(200)
    expect(vertexResponse.status).toBe(200)
    expect(stylesheetResponse.status).toBe(200)

    const $vertex = await render$('/vertex')
    const $fragment = await render$('/fragment')
    expect($vertex('#vertex').text()).toContain('gl_Position = vec4(position, 1.0);')
    expect($fragment('#fragment').text()).toContain('gl_FragColor = color()')
    expect($fragment('#fragment').text()).toContain('return vec4(1.0);')
    expect($fragment('#fragment').text()).not.toContain('#pragma glslify:')

    await openPage(browser, next, '/vertex')
    expect(await innerText(browser, '#vertex')).toBe($vertex('#vertex').text())
    await browser.goto(next.url + '/fragment')
    expect(await innerText(browser, '#fragment')).toBe($fragment('#fragment').text())
    await browser.goto(next.url + '/stylesheet')
    await browser.locator('#styled').waitFor({ timeout: 5000 })
    expect(
      await browser.evaluate(() => getComputedStyle(document.querySelector('#styled')!).color)
    ).toBe('rgb(255, 0, 0)')
  })
})
