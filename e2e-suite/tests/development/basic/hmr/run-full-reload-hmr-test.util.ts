import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { browserLogs, openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { innerText } from '../../../../support/page.ts'
import { retry } from '../../../e2e/element-reads.util.ts'
import { elementText } from '../../app-dir/element.util.ts'
import { cliOutput, createHmrApp, type HmrOptions } from './hmr.util.ts'

async function updatedText(browser: Browser) {
  await browser.locator('#updated').first().waitFor({ timeout: 10_000 })
  return innerText(browser, '#updated')
}

export function runFullReloadHmrTest({ source, nextConfig }: HmrOptions) {
  const next = createHmrApp({ source, nextConfig })
  const { basePath } = nextConfig

  test('should warn about full reload in cli output - anonymous page function', async ({
    browser,
  }) => {
    const start = (await cliOutput(next)).length
    await openPage(browser, next, basePath + '/hmr/anonymous-page-function', { recordLogs: true })
    const cliWarning =
      'Fast Refresh had to perform a full reload when ./pages/hmr/anonymous-page-function.js changed. Read more: https://nextjs.org/docs/messages/fast-refresh-reload'

    expect(await elementText(browser, 'p')).toBe('hello world')
    expect((await cliOutput(next)).slice(start)).not.toContain(cliWarning)

    const currentFileContent = await next.call<string>(
      'readFile',
      './pages/hmr/anonymous-page-function.js'
    )
    const newFileContent = currentFileContent.replace(
      '<p>hello world</p>',
      '<p id="updated">hello world!!!</p>'
    )
    await next.patchFile('./pages/hmr/anonymous-page-function.js', newFileContent)

    expect(await updatedText(browser)).toBe('hello world!!!')

    // CLI warning
    expect((await cliOutput(next)).slice(start)).toContain(cliWarning)

    // Browser warning
    const logs = await browserLogs(browser)
    expect(
      logs.some(({ message }) =>
        message.includes(
          "Fast Refresh will perform a full reload when you edit a file that's imported by modules outside of the React rendering tree."
        )
      )
    ).toBeTruthy()
  })

  test('should warn about full reload in cli output - runtime-error', async ({ browser }) => {
    const start = (await cliOutput(next)).length
    await openPage(browser, next, basePath + '/hmr/runtime-error', { recordLogs: true })
    const cliWarning = 'Fast Refresh had to perform a full reload due to a runtime error.'

    await retry(async () => {
      expect(await overlay(browser).getRedboxHeader()).toMatch(/whoops is not defined/)
    })
    expect((await cliOutput(next)).slice(start)).not.toContain(cliWarning)

    const currentFileContent = await next.call<string>('readFile', './pages/hmr/runtime-error.js')
    const newFileContent = currentFileContent.replace('whoops', '<p id="updated">whoops</p>')
    await next.patchFile('./pages/hmr/runtime-error.js', newFileContent)

    expect(await updatedText(browser)).toBe('whoops')

    // CLI warning
    expect((await cliOutput(next)).slice(start)).toContain(cliWarning)

    // Browser warning
    const logs = await browserLogs(browser)
    expect(
      logs.some(({ message }) =>
        message.includes(
          '[Fast Refresh] performing full reload because your application had an unrecoverable error'
        )
      )
    ).toBeTruthy()
  })
}
