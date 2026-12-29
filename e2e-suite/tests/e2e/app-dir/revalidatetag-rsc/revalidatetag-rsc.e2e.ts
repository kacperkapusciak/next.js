// Ported from test/e2e/app-dir/revalidatetag-rsc/revalidatetag-rsc.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'
import { element } from '../element.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('revalidateTag-rsc', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/revalidatetag-rsc/revalidatetag-rsc.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should revalidate fetch cache if revalidateTag invoked via server action', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const randomNumber = await (await element(browser, '#data')).textContent()
    await browser.reload()
    const randomNumber2 = await (await element(browser, '#data')).textContent()
    expect(randomNumber).toEqual(randomNumber2)

    await (await element(browser, '#submit-form')).click()

    await expect(async () => {
      const randomNumber3 = await (await element(browser, '#data')).textContent()
      expect(randomNumber3).not.toEqual(randomNumber)
    }).toPass({ timeout: 3_000 })
  })

  if (!isNextDeploy) {
    // skipped in deploy because it uses `next.cliOutput`
    test('should error if revalidateTag is called during render', async ({ browser }) => {
      await openPage(browser, next, '/')
      await (await element(browser, '#revalidate-via-page')).click()

      if (isNextDev) {
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toContain(
          'Route "/revalidate_via_page": `revalidateTag("revalidatetag-rsc:data")` can\'t be called during render.'
        )
      } else {
        await expect
          .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
            timeout: 3_000,
          })
          .toContain('This page couldn\u2019t load')
      }

      expect(await next.get('cliOutput')).toContain(
        'Route "/revalidate_via_page": `revalidateTag("revalidatetag-rsc:data")` can\'t be called during render. Call it from a Server Action or Route Handler instead.\nLearn more: https://nextjs.org/docs/messages/revalidate-in-use-cache'
      )
    })

    test('should error if revalidateTag is called inside a cached function', async ({
      browser,
    }) => {
      await openPage(browser, next, '/')
      await (await element(browser, '#revalidate-via-cache')).click()

      if (isNextDev) {
        await overlay(browser).waitForRedbox()
        expect(await overlay(browser).getRedboxHeader()).toContain(
          'Route "/revalidate_via_cache": `revalidateTag("revalidatetag-rsc:data")` can\'t be called inside a cached function.'
        )
      } else {
        await expect
          .poll(() => browser.evaluate<string>('document.documentElement.innerHTML'), {
            timeout: 3_000,
          })
          .toContain('This page couldn\u2019t load')
      }

      expect(await next.get('cliOutput')).toContain(
        'Route "/revalidate_via_cache": `revalidateTag("revalidatetag-rsc:data")` can\'t be called inside a cached function. Call it from a Server Action or Route Handler instead.\nLearn more: https://nextjs.org/docs/messages/revalidate-in-use-cache'
      )
    })
  }
})
