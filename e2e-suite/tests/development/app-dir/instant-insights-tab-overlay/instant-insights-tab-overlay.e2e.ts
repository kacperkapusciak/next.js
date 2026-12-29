// Ported from test/development/app-dir/instant-insights-tab-overlay/instant-insights-tab-overlay.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

type JsonValue = Parameters<Browser['evaluate']>[1]

const devToolsIndicator = (browser: Browser) =>
  browser.locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')

async function toggleDevToolsIndicatorPopover(browser: Browser) {
  const indicator = devToolsIndicator(browser)
  await indicator.waitFor({ timeout: 5_000 })
  await indicator.click()
}

test.describe('instant insights tab overlay', () => {
  const next = createNextApp({
    source:
      'test/development/app-dir/instant-insights-tab-overlay/instant-insights-tab-overlay.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  // The dev overlay UI lives inside <nextjs-portal>'s shadow DOM, so we
  // can't use Playwright's regular selectors.
  function evalInPortal<T extends JsonValue>(browser: Browser, fn: (root: any) => T) {
    return browser.evaluate<T>(`(() => {
      const portal = document.querySelector('nextjs-portal');
      const root = portal && portal.shadowRoot;
      if (!root) return null;
      return (${fn.toString()})(root);
    })()`)
  }

  function getIndicatorPillState(browser: Browser) {
    return evalInPortal(browser, (root) => {
      const badge = root.querySelector('[data-next-badge]')
      if (!badge) return null
      return {
        hasError: badge.getAttribute('data-error') === 'true',
        insightsOnly: badge.getAttribute('data-insights-only') === 'true',
        text: badge.textContent?.trim() ?? '',
      }
    })
  }

  function getBadgeCursors(browser: Browser) {
    return evalInPortal(browser, (root: ShadowRoot) => {
      const badge = root.querySelector('[data-next-badge]')
      const mark = badge?.querySelector('[data-next-mark]')
      if (!badge || !mark) return null
      return {
        badge: getComputedStyle(badge).cursor,
        mark: getComputedStyle(mark).cursor,
      }
    })
  }

  function hasErrorOverlayTabBar(browser: Browser) {
    return evalInPortal(browser, (root) => {
      return !!root.querySelector('[data-nextjs-error-overlay-tab-bar]')
    })
  }

  function clickIndicatorPill(browser: Browser) {
    return browser.evaluate(`(() => {
      const portal = document.querySelector('nextjs-portal');
      const root = portal && portal.shadowRoot;
      if (!root) return null;
      root.querySelector('[data-issues-open]')?.click();
      return null;
    })()`)
  }

  function getErrorOverlayNavLayout(browser: Browser) {
    return evalInPortal(browser, (root) => {
      const nav = [
        ...root.querySelectorAll('[data-nextjs-error-overlay-nav]'),
      ].find((element: Element) => element.getBoundingClientRect().width > 0)
      const left = nav?.querySelector('[data-side="left"]')
      const right = nav?.querySelector('[data-side="right"]')
      const leftContent = left?.firstElementChild
      const rightContent = right?.firstElementChild
      if (!nav || !leftContent || !rightContent) return null

      return {
        leftTop: leftContent.getBoundingClientRect().top,
        leftBottom: leftContent.getBoundingClientRect().bottom,
        leftEdge: leftContent.getBoundingClientRect().left,
        rightTop: rightContent.getBoundingClientRect().top,
        rightBottom: rightContent.getBoundingClientRect().bottom,
        rightLeft: rightContent.getBoundingClientRect().left,
        rightEdge: rightContent.getBoundingClientRect().right,
        leftWidth: leftContent.getBoundingClientRect().width,
        rightWidth: rightContent.getBoundingClientRect().width,
        navRightEdge: nav.getBoundingClientRect().right,
        navBottomEdge: nav.getBoundingClientRect().bottom,
        navPaddingLeft: parseFloat(getComputedStyle(nav).paddingLeft),
        navPaddingRight: parseFloat(getComputedStyle(nav).paddingRight),
        navPaddingBottom: parseFloat(getComputedStyle(nav).paddingBottom),
        clientWidth: nav.clientWidth,
        scrollWidth: nav.scrollWidth,
      }
    })
  }

  function getErrorOverlayTabCounts(browser: Browser) {
    return evalInPortal(browser, (root) => {
      const bar = root.querySelector('[data-nextjs-error-overlay-tab-bar]')
      if (!bar) return null
      const tabs = bar.querySelectorAll('.error-overlay-tab')
      const parseTotal = (tab: Element | undefined) => {
        const totalEl = tab?.querySelector(
          '.error-overlay-pagination-count > span:last-child'
        )
        return parseInt(totalEl?.textContent || '0', 10)
      }
      return {
        errors: parseTotal(tabs[0]),
        instant: parseTotal(tabs[1]),
      }
    })
  }

  function getActiveErrorOverlayTab(browser: Browser) {
    return evalInPortal(browser, (root) => {
      const bar = root.querySelector('[data-nextjs-error-overlay-tab-bar]')
      if (!bar) return null
      const tabs = [...bar.querySelectorAll('.error-overlay-tab')]
      const activeIndex = tabs.findIndex(
        (tab) => tab.getAttribute('data-active') === 'true'
      )
      if (activeIndex === -1) return null
      return activeIndex === 0 ? 'errors' : 'instant'
    })
  }

  function getErrorOverlayTabs(browser: Browser) {
    return evalInPortal(browser, (root) => {
      const bar = root.querySelector('[data-nextjs-error-overlay-tab-bar]')
      if (!bar) return null
      const variants = ['errors', 'instant'] as const
      return [...bar.querySelectorAll('.error-overlay-tab')].map(
        (tab: any, index: number) => ({
          variant: variants[index],
          disabled: tab.disabled === true,
          active: tab.getAttribute('data-active') === 'true',
        })
      )
    })
  }

  function clickIssuesTab(browser: Browser) {
    return browser.evaluate(`(() => {
      const portal = document.querySelector('nextjs-portal');
      const root = portal && portal.shadowRoot;
      if (!root) return null;
      const tabs = root.querySelectorAll(
        '[data-nextjs-error-overlay-tab-bar] .error-overlay-tab'
      );
      tabs[0] && tabs[0].click();
      return null;
    })()`)
  }

  function clickInsightsTab(browser: Browser) {
    return browser.evaluate(`(() => {
      const portal = document.querySelector('nextjs-portal');
      const root = portal && portal.shadowRoot;
      if (!root) return null;
      const tabs = root.querySelectorAll(
        '[data-nextjs-error-overlay-tab-bar] .error-overlay-tab'
      );
      tabs[1] && tabs[1].click();
      return null;
    })()`)
  }

  test('shows a grab cursor on the idle badge', async ({ browser }) => {
    await openPage(browser, next, '/')

    await expect(async () => {
      expect(await getBadgeCursors(browser)).toEqual({
        badge: 'grab',
        mark: 'grab',
      })
    }).toPass({ timeout: 3_000 })
  })

  test('should show a red pill and no tab bar when only an Issue is present', async ({ browser }) => {
    await openPage(browser, next, '/issue-only')

    await expect(async () => {
      const state = await getIndicatorPillState(browser)
      expect(state).not.toBeNull()
      expect(state!.hasError).toBe(true)
      expect(state!.insightsOnly).toBe(false)
      expect(state!.text).toMatch(/1\s*Issue/i)
    }).toPass({ timeout: 3_000 })

    expect(await hasErrorOverlayTabBar(browser)).toBe(false)
  })

  test('should wrap the mobile overlay header only when it does not fit', async ({ browser }) => {
    await openPage(browser, next, '/issue-only')

    await expect(async () => {
      expect((await getIndicatorPillState(browser))?.text).toMatch(/1\s*Issue/i)
    }).toPass({ timeout: 3_000 })

    await browser.setViewport({ width: 767, height: 844 })
    await clickIndicatorPill(browser)

    await expect(async () => {
      const layout = await getErrorOverlayNavLayout(browser)
      expect(layout).not.toBeNull()
      expect(Math.abs(layout!.rightTop - layout!.leftTop)).toBeLessThan(4)
      expect(
        Math.abs(
          layout!.navRightEdge - layout!.rightEdge - layout!.navPaddingRight
        )
      ).toBeLessThan(2)
      expect(layout!.scrollWidth).toBe(layout!.clientWidth)
    }).toPass({ timeout: 3_000 })

    await browser.setViewport({ width: 390, height: 844 })
    const mobileLayout = (await getErrorOverlayNavLayout(browser))!
    const wrappedWidth = Math.ceil(
      Math.max(mobileLayout.leftWidth, mobileLayout.rightWidth) +
        390 -
        mobileLayout.clientWidth +
        mobileLayout.navPaddingLeft +
        mobileLayout.navPaddingRight +
        4
    )
    await browser.setViewport({ width: wrappedWidth, height: 844 })

    await expect(async () => {
      const layout = await getErrorOverlayNavLayout(browser)
      expect(layout).not.toBeNull()
      expect(layout!.rightTop - layout!.leftTop).toBeGreaterThan(4)
      expect(Math.abs(layout!.rightLeft - layout!.leftEdge)).toBeLessThan(2)
      expect(layout!.rightTop - layout!.leftBottom).toBeCloseTo(8, 0)
      expect(
        Math.abs(
          layout!.navBottomEdge - layout!.rightBottom - layout!.navPaddingBottom
        )
      ).toBeLessThan(2)
      expect(layout!.scrollWidth).toBe(layout!.clientWidth)
    }).toPass({ timeout: 3_000 })
  })

  test('should show an amber pill when only an Insight is present', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/insight-only"]').first().click()

    await expect(async () => {
      const state = await getIndicatorPillState(browser)
      expect(state).not.toBeNull()
      expect(state!.hasError).toBe(false)
      expect(state!.insightsOnly).toBe(true)
      expect(state!.text).toMatch(/1\s*Insight/i)
    }).toPass({ timeout: 3_000 })

    expect(await hasErrorOverlayTabBar(browser)).toBe(true)
    expect(await getActiveErrorOverlayTab(browser)).toBe('instant')

    expect(await getErrorOverlayTabs(browser)).toEqual([
      { variant: 'errors', disabled: true, active: false },
      { variant: 'instant', disabled: false, active: true },
    ])
    expect(await getErrorOverlayTabCounts(browser)).toEqual({
      errors: 0,
      instant: 1,
    })
  })

  test('opens Issues on a render crash after viewing Insights', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/insight-only"]').first().click()

    const insightsChip = '[data-issues-tab="instant"]'
    const openDialog = '[data-nextjs-dialog-root][data-rendered="true"]'
    await browser.locator(insightsChip).first().click()
    await browser.locator(openDialog).first().waitFor({ timeout: 10_000 })
    expect(await getActiveErrorOverlayTab(browser)).toBe('instant')
    await browser.locator(insightsChip).first().click()
    await browser.locator(openDialog).waitFor({ state: 'hidden', timeout: 60_000 })

    await browser.locator('button').filter({ hasText: 'Crash during render' }).click()
    await browser.locator(openDialog).first().waitFor({ timeout: 10_000 })
    await expect(async () => {
      expect((await getErrorOverlayTabCounts(browser))?.instant).toBe(1)
      expect(await getActiveErrorOverlayTab(browser)).toBe('errors')
      expect(await overlay(browser).getRedboxDescription()).toContain(
        'Crash after viewing an Insight'
      )
    }).toPass({ timeout: 3_000 })
  })

  test('should not switch tabs when clicking a disabled tab', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/insight-only"]').first().click()

    await expect(async () => {
      expect(await getActiveErrorOverlayTab(browser)).toBe('instant')
    }).toPass({ timeout: 3_000 })

    await clickIssuesTab(browser)
    expect(await getActiveErrorOverlayTab(browser)).toBe('instant')
  })

  test('should show both tabs when an Issue and an Insight coexist', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/issue-only"]').first().click()

    await expect(async () => {
      const state = await getIndicatorPillState(browser)
      expect(state?.text).toMatch(/1\s*Issue/i)
    }).toPass({ timeout: 3_000 })

    await browser.evaluate('(history.back(), null)')
    await browser.locator('a[href="/insight-only"]').first().waitFor({ timeout: 10_000 })
    await browser.locator('a[href="/insight-only"]').first().click()

    await expect(async () => {
      const counts = await getErrorOverlayTabCounts(browser)
      expect(counts).toEqual({ errors: 1, instant: 1 })
    }).toPass({ timeout: 3_000 })

    const pill = await getIndicatorPillState(browser)
    expect(pill?.hasError).toBe(true)
    expect(pill?.insightsOnly).toBe(false)
    expect(
      await evalInPortal(browser, (root: ShadowRoot) =>
        Array.from(root.querySelectorAll('[data-issues-open]'), (button) =>
          button.getAttribute('aria-label')
        )
      )
    ).toEqual(['Open 1 issue', 'Open 1 Insight'])

    expect(await getErrorOverlayTabs(browser)).toEqual([
      { variant: 'errors', disabled: false, active: true },
      { variant: 'instant', disabled: false, active: false },
    ])

    if (
      !(await evalInPortal(browser, (root: ShadowRoot) =>
        Boolean(
          root.querySelector('[data-nextjs-dialog-root][data-rendered="true"]')
        )
      ))
    ) {
      await clickIndicatorPill(browser)
    }
    await expect(async () => {
      expect(
        await evalInPortal(browser, (root: ShadowRoot) =>
          Boolean(
            root.querySelector(
              '[data-nextjs-dialog-root][data-rendered="true"]'
            )
          )
        )
      ).toBe(true)
    }).toPass({ timeout: 3_000 })
    await evalInPortal(browser, (root: ShadowRoot) => {
      root
        .querySelector('[data-nextjs-dialog-root]')
        ?.setAttribute('data-test-open-dialog', '')
      return null
    })

    await clickInsightsTab(browser)
    await expect(async () => {
      expect(await getActiveErrorOverlayTab(browser)).toBe('instant')
    }).toPass({ timeout: 3_000 })

    for (const tab of ['errors', 'instant'] as const) {
      await browser.locator(`[data-issues-tab="${tab}"]`).first().click()
      await expect(async () => {
        expect(await getActiveErrorOverlayTab(browser)).toBe(tab)
        expect(
          await evalInPortal(browser, (root: ShadowRoot) =>
            Boolean(
              root.querySelector(
                '[data-test-open-dialog][data-rendered="true"]'
              )
            )
          )
        ).toBe(true)
      }).toPass({ timeout: 3_000 })
    }

    await browser.locator('[data-issues-tab="instant"]').first().click()
    const expandedCursorStyles = await evalInPortal(
      browser,
      (root: ShadowRoot) => {
        const badge = root.querySelector('[data-next-badge]')
        if (!badge) return null
        const controls = badge.querySelectorAll('button')
        return {
          badge: getComputedStyle(badge).cursor,
          controlsArePointers:
            controls.length > 0 &&
            Array.from(controls).every(
              (button) => getComputedStyle(button).cursor === 'pointer'
            ),
        }
      }
    )
    expect(expandedCursorStyles).toEqual({
      badge: 'default',
      controlsArePointers: true,
    })
    await browser.locator('[data-issues-collapse]').first().click()
    await expect(async () => {
      expect(await browser.locator('[data-collapsed-count]').first().textContent()).toBe('2')
      expect(
        await browser.locator('#next-logo').first().getAttribute('aria-label')
      ).toBe('Show 2 diagnostics')
      expect(await getBadgeCursors(browser)).toEqual({
        badge: 'grab',
        mark: 'grab',
      })
    }).toPass({ timeout: 3_000 })
  })

  test('should clear the Insight when navigating away from the offending route', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/insight-only"]').first().click()

    await expect(async () => {
      const state = await getIndicatorPillState(browser)
      expect(state?.text).toMatch(/1\s*Insight/i)
    }).toPass({ timeout: 3_000 })

    await browser.evaluate('(history.back(), null)')
    await browser.locator('a[href="/insight-only"]').first().waitFor({ timeout: 10_000 })

    await expect(async () => {
      const state = await getIndicatorPillState(browser)
      expect(state).not.toBeNull()
      expect(state!.hasError).toBe(false)
      expect(state!.insightsOnly).toBe(false)
    }).toPass({ timeout: 3_000 })
  })

  test('should restore a collapsed badge, hide current diagnostics, and show new diagnostics', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/insight-only"]').first().click()
    await expect(async () => {
      expect((await getIndicatorPillState(browser))?.text).toMatch(
        /1\s*Insight/i
      )
    }).toPass({ timeout: 3_000 })
    await clickIndicatorPill(browser)

    await browser.locator('[aria-label="Collapse badge"]').first().click()
    await expect(async () => {
      expect(await browser.evaluate(`!!document.querySelector('[data-issues]')`)).toBe(false)
      expect(
        await evalInPortal(browser, (root) => root.activeElement?.id ?? null)
      ).toBe('next-logo')
    }).toPass({ timeout: 3_000 })
    // Collapsed, the colored N stands in for the diagnostics: clicking it
    // expands the badge again instead of opening the menu.
    await browser.locator('#next-logo').first().click()
    await expect(async () => {
      expect((await getIndicatorPillState(browser))?.text).toMatch(
        /1\s*Insight/i
      )
    }).toPass({ timeout: 3_000 })
    await browser.locator('[data-issues-collapse]').first().click()
    await toggleDevToolsIndicatorPopover(browser)
    await expect(async () => {
      expect((await getIndicatorPillState(browser))?.text).toMatch(
        /1\s*Insight/i
      )
    }).toPass({ timeout: 3_000 })
    await toggleDevToolsIndicatorPopover(browser)
    await browser.locator('[role="menuitem"]').filter({ hasText: 'Diagnostics' }).click()
    await expect(async () => {
      expect((await getIndicatorPillState(browser))?.text).toMatch(
        /1\s*Insight/i
      )
    }).toPass({ timeout: 3_000 })

    await clickIndicatorPill(browser)
    await toggleDevToolsIndicatorPopover(browser)
    await browser.locator('[data-preferences]').first().click()
    await browser.locator('select[name="position"]').first().waitFor({ timeout: 10_000 })
    await browser.locator('[data-hide-dev-tools]').first().click()
    await expect(devToolsIndicator(browser)).toHaveCount(0, { timeout: 3_000 })

    // Hiding acknowledges the current diagnostic, without disabling validation
    // or suppressing diagnostics reported afterwards.
    await browser.evaluate(() => {
      console.error('A new diagnostic after hiding DevTools')
      return null
    })
    await expect(async () => {
      expect((await getIndicatorPillState(browser))?.text).toMatch(/Issue/i)
    }).toPass({ timeout: 3_000 })
    await clickIndicatorPill(browser)

    // The menu is directly available beside a diagnostic even when the
    // idle indicator is hidden, without having to dismiss the diagnostic.
    await toggleDevToolsIndicatorPopover(browser)
    await browser.locator('[data-preferences]').first().click()
    await browser.locator('select[name="position"]').first().waitFor({ timeout: 10_000 })
    // New diagnostics keep the menu available, but the idle indicator is
    // still hidden. The Show indicator switch must reflect that.
    await expect(browser.locator('[data-hide-dev-tools]').first()).toHaveAttribute(
      'aria-checked',
      'false'
    )
    await browser.locator('[data-hide-dev-tools]').first().click()
    await toggleDevToolsIndicatorPopover(browser)
    await browser.locator('[data-preferences]').first().click()
    await expect(browser.locator('[data-hide-dev-tools]').first()).toHaveAttribute(
      'aria-checked',
      'true'
    )
    await browser.locator('[data-hide-dev-tools]').first().click()
    await expect(devToolsIndicator(browser)).toHaveCount(0, { timeout: 3_000 })
    await browser.evaluate(() => {
      console.error('Another new diagnostic after hiding DevTools')
      return null
    })
    await expect(async () => {
      expect((await getIndicatorPillState(browser))?.text).toMatch(/Issue/i)
    }).toPass({ timeout: 3_000 })
    await clickIndicatorPill(browser)
    await browser.locator('[aria-label="Dismiss badge"]').first().click()
    await expect(devToolsIndicator(browser)).toHaveCount(0, { timeout: 3_000 })
  })
})
