// Ported from test/development/app-dir/instant-validation-scheduling/instant-validation-scheduling.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage, type LivePage } from '../../../../support/open.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

const { parseValidationMessages, waitForValidationEnd, waitForValidationStart } =
  await loadRepoHelper<typeof import('../../../../../test/lib/e2e-utils/instant-validation.ts')>(
    'test/lib/e2e-utils/instant-validation.ts'
  )

type ValidationEvent = ReturnType<typeof parseValidationMessages>[number]

test.describe('instant-validation-scheduling', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/instant-validation-scheduling/instant-validation-scheduling.test.ts',
    setup: {
      env: {
        NEXT_TEST_LOG_VALIDATION: '1',
        // Keep validation active while the next document request reaches the
        // scheduler; cancellation releases this delay immediately.
        NEXT_TEST_DEV_VALIDATION_DELAY_MS: '2000',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function waitForValidationTerminal(
    requestId: string,
    getOutput: () => string
  ): Promise<ValidationEvent> {
    let terminal: ValidationEvent | undefined
    await expect(() => {
      terminal = parseValidationMessages(getOutput()).find(
        (event) =>
          event.requestId === requestId &&
          (event.type === 'validation_end' || event.type === 'validation_aborted')
      )
      expect(terminal).toBeDefined()
    }).toPass({ timeout: 3_000 })
    return terminal!
  }

  async function navigate(browser: Browser, act: RouterAct, href: string, destinationText: string) {
    // Activity keeps the previous routes in the document, hidden.
    await act(async () => {
      await browser.locator(`input[data-link-accordion="${href}"]:visible`).click()
      await browser.locator(`a[href="${href}"]:visible`).click()
    })
    const route = browser.locator('#route:visible')
    await route.waitFor({ timeout: 5_000 })
    await expect(route).toHaveText(destinationText, { timeout: 3_000 })
  }

  test('aborts superseded validations from successive navigations in one document', async ({
    browser,
  }) => {
    let page!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(browserPage) {
        page = browserPage
      },
    })
    const act = createRouterAct(page)
    const cliStart = (await next.get<string>('cliOutput')).length
    const getOutput = () => next.cliOutput.slice(cliStart)

    await navigate(browser, act, '/routes/a', 'route-a')
    const validationA = await waitForValidationStart(await browser.url(), getOutput)
    await navigate(browser, act, '/routes/b', 'route-b')
    expect(await waitForValidationTerminal(validationA.requestId, getOutput)).toMatchObject({
      type: 'validation_aborted',
    })

    const validationB = await waitForValidationStart(await browser.url(), getOutput)
    await navigate(browser, act, '/routes/c', 'route-c')
    expect(await waitForValidationTerminal(validationB.requestId, getOutput)).toMatchObject({
      type: 'validation_aborted',
    })

    const validationC = await waitForValidationStart(await browser.url(), getOutput)
    expect(await waitForValidationEnd(validationC, getOutput)).toMatchObject({
      type: 'validation_end',
    })
  })

  test('does not supersede validation from another browser document', async ({ browser }) => {
    let pageB!: LivePage
    await openPage(browser, next, '/', {
      beforePageLoad(browserPage) {
        pageB = browserPage
      },
    })
    const actB = createRouterAct(pageB)
    const cliStart = (await next.get<string>('cliOutput')).length
    const getOutput = () => next.cliOutput.slice(cliStart)

    // A second document beside the active tab, which `browser` keeps driving.
    const pageA = await pageB.context().newPage()
    await pageA.goto(`${next.url}/routes/a`)
    const validationA = await waitForValidationStart(pageA.url(), getOutput)

    await navigate(browser, actB, '/routes/b', 'route-b')
    const validationB = await waitForValidationStart(await browser.url(), getOutput)

    expect(await waitForValidationEnd(validationA, getOutput)).toMatchObject({
      type: 'validation_end',
    })
    expect(await waitForValidationEnd(validationB, getOutput)).toMatchObject({
      type: 'validation_end',
    })

    await pageA.close()
  })
})
