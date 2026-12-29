// Ported from test/development/app-dir/devtools-position/bottom-left.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const redbox = 'nextjs-portal [aria-labelledby="nextjs__container_errors_label"]'

async function waitForDevToolsIndicator(browser: Browser) {
  await browser
    .locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
    .waitFor({ timeout: 5000 })
}

async function getDevIndicatorPosition(browser: Browser) {
  await waitForDevToolsIndicator(browser)

  return browser.evaluate(
    () =>
      [...document.querySelectorAll('nextjs-portal')]
        .find((portal) => portal.shadowRoot!.querySelector('[data-nextjs-toast]'))
        ?.shadowRoot!.querySelector('[data-nextjs-toast]')
        ?.getAttribute('style') || ''
  )
}

async function expectLogoToStayAnchored(browser: Browser) {
  await waitForDevToolsIndicator(browser)
  await browser.evaluate(() => {
    console.error('Expand the DevTools badge')
    return null
  })

  const badge = browser.locator('[data-next-badge]')
  const collapse = browser.locator('[data-next-badge] >> [data-issues-collapse]')
  const logo = browser.locator('[data-next-badge] >> [data-next-mark]')
  await collapse.waitFor()
  // Wait for the initial expansion to settle before recording the logo position.
  await badge.scrollIntoView()
  const initialX = await browser.evaluate(() => {
    const portal = [...document.querySelectorAll('nextjs-portal')].find((el) =>
      el.shadowRoot!.querySelector('[data-next-badge]')
    )!
    return portal
      .shadowRoot!.querySelector('[data-next-badge] [data-next-mark]')!
      .getBoundingClientRect().x
  })

  // Keep the real width transition available to seek, even on a slow runner.
  await browser.evaluate(() => {
    const portal = [...document.querySelectorAll('nextjs-portal')].find((el) =>
      el.shadowRoot!.querySelector('[data-next-badge]')
    )!
    portal.shadowRoot!.querySelector<HTMLElement>(
      '[data-next-badge]'
    )!.style.transitionDuration = '60s'
    return null
  })
  for (const button of [collapse, logo]) {
    await button.click()
    let samples: { width: number; x: number }[] = []
    await expect(async () => {
      samples = await browser.evaluate(() => {
        const portal = [...document.querySelectorAll('nextjs-portal')].find((el) =>
          el.shadowRoot!.querySelector('[data-next-badge]')
        )!
        const el = portal.shadowRoot!.querySelector('[data-next-badge]')!
        const transition = el
          .getAnimations()
          .find((a) => a instanceof CSSTransition && a.transitionProperty === 'width')
        if (!transition) throw new Error('Waiting for the badge width transition')

        const mark = el.querySelector('[data-next-mark]')!
        const duration = Number(transition.effect!.getComputedTiming().duration)
        transition.pause()
        const result = [0, 0.5, 1].map((fraction) => {
          transition.currentTime = duration * fraction
          return {
            width: el.getBoundingClientRect().width,
            x: mark.getBoundingClientRect().x,
          }
        })
        transition.finish()
        return result
      })
    }).toPass({ timeout: 3000 })
    const [start, middle, end] = samples

    expect(middle.width).toBeGreaterThan(Math.min(start.width, end.width))
    expect(middle.width).toBeLessThan(Math.max(start.width, end.width))
    for (const { x } of [start, middle, end]) {
      expect(Math.abs(x - initialX)).toBeLessThanOrEqual(1)
    }
  }
}

test.describe('devtools-position-bottom-left', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/devtools-position/bottom-left.test.ts',
    setup: {
      nextConfig: {
        devIndicators: {
          position: 'bottom-left',
        },
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should devtools indicator position initially be bottom-left when configured', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const style = await getDevIndicatorPosition(browser)
    expect(style).toContain('bottom: 20px')
    expect(style).toContain('left: 20px')
  })

  test('keeps the logo anchored when collapsing and reopening on the left', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    await expectLogoToStayAnchored(browser)
  })

  test('drags the Issues button without opening it or clicking the app underneath', async ({
    browser,
    screen,
  }) => {
    await openPage(browser, next, '/')
    await waitForDevToolsIndicator(browser)
    await browser.evaluate(() => {
      console.error('Show an issue on the badge')
      return null
    })

    const issue = screen.getByRole('button', { name: 'Open 1 issue', exact: false })
    const checkbox = screen.getByRole('checkbox', { name: 'App control', exact: false })
    await issue.dragTo(checkbox)
    await expect(async () => {
      const position = await getDevIndicatorPosition(browser)
      expect(position).toContain('top: 20px')
      expect(position).toContain('right: 20px')
    }).toPass({ timeout: 3000 })
    expect(await browser.locator(redbox).isVisible()).toBe(false)
    expect(await checkbox.isChecked()).toBe(false)

    await checkbox.click()
    expect(await checkbox.isChecked()).toBe(true)
    await issue.click()
    await browser.locator(redbox).waitFor()
  })
})
