// Ported from test/production/app-dir/ssg-single-pass/ssg-single-pass.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('ssg-single-pass', () => {
  const next = createNextApp({
    source: 'test/production/app-dir/ssg-single-pass/ssg-single-pass.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const cliOutput = () => next.get<string>('cliOutput')
  const countRenders = (output: string) => output.split('home page rendered').length - 1

  test('should only render the page once during build', async () => {
    expect(countRenders(await cliOutput())).toBe(1)
  })

  test('should only render the page once during an ISR revalidation', async ({ browser }) => {
    expect(countRenders(await cliOutput())).toBe(1)
    await openPage(browser, next, '/')
    const randomNumber = browser.locator('#random-number')
    await randomNumber.waitFor({ timeout: 5_000 })
    const initialRandomNumber = await randomNumber.textContent()
    expect(initialRandomNumber).toMatch(/\d+/)
    // grab the index of the last log message so we can start
    // parsing future logs from there
    const outputIndex = (await cliOutput()).length

    // trigger a revalidation
    const response = await (await fetch(next.url + '/revalidate')).json()
    expect(response.success).toBe(true)

    await expect(async () => {
      // Retry until the data has been revalidated
      await browser.reload()

      await randomNumber.waitFor({ timeout: 5_000 })
      const newRandomNumber = await randomNumber.textContent()
      expect(newRandomNumber).toMatch(/\d+/)
      expect(newRandomNumber).not.toBe(initialRandomNumber)

      expect(countRenders((await cliOutput()).slice(outputIndex))).toBe(1)
    }).toPass({ timeout: 3_000 })
  })
})
