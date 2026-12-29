// Ported from test/development/app-dir/devtools-position/default-position.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function getDevIndicatorPosition(browser: Browser) {
  await browser
    .locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
    .waitFor({ timeout: 5000 })

  return browser.evaluate(
    () =>
      [...document.querySelectorAll('nextjs-portal')]
        .find((portal) => portal.shadowRoot!.querySelector('[data-nextjs-toast]'))
        ?.shadowRoot!.querySelector('[data-nextjs-toast]')
        ?.getAttribute('style') || ''
  )
}

test.describe('devtools-position-default', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/devtools-position/default-position.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should devtools indicator position initially be bottom-left by default', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')
    const style = await getDevIndicatorPosition(browser)
    expect(style).toContain('bottom: 20px')
    expect(style).toContain('left: 20px')
  })

  test('should disable browser touch gestures on the draggable indicator', async ({ browser }) => {
    await openPage(browser, next, '/')
    await getDevIndicatorPosition(browser)

    const touchAction = await browser.evaluate(() => {
      const portal = Array.from(document.querySelectorAll('nextjs-portal')).find((p) =>
        p.shadowRoot?.querySelector('[data-nextjs-toast]')
      )
      const indicator = portal?.shadowRoot?.querySelector('[data-nextjs-toast]')
      const draggable = indicator?.firstElementChild

      return draggable ? getComputedStyle(draggable).touchAction : null
    })

    expect(touchAction).toBe('none')
  })

  test('should end the drag when the pointer is cancelled', async ({ browser }) => {
    await openPage(browser, next, '/')
    await getDevIndicatorPosition(browser)

    // A user agent cancels a gesture (a browser/system gesture takes over, a
    // second finger arrives) by firing pointercancel and no pointerup, and it
    // implicitly releases pointer capture as it does so. Pointer capture is
    // owned by the UA and cannot be driven from script, so the three capture
    // methods are stubbed to exactly that post-cancel behaviour: capture is no
    // longer held, and releasing it throws NotFoundError.
    const result = await browser.evaluate(() => {
      const portal = Array.from(document.querySelectorAll('nextjs-portal')).find((p) =>
        p.shadowRoot?.querySelector('[data-nextjs-toast]')
      )
      const indicator = portal?.shadowRoot?.querySelector('[data-nextjs-toast]')
      const draggable = indicator?.firstElementChild as HTMLElement
      const logo = draggable.querySelector('[data-next-mark]')!

      Element.prototype.setPointerCapture = function () {}
      Element.prototype.hasPointerCapture = function () {
        return false
      }
      Element.prototype.releasePointerCapture = function () {
        throw new DOMException(
          "Failed to execute 'releasePointerCapture' on 'Element': No active pointer with the given id is found.",
          'NotFoundError'
        )
      }

      const errors: string[] = []
      window.addEventListener('error', (event) => errors.push(event.message))

      const pointerEvent = (type: string, x: number, y: number) =>
        new PointerEvent(type, {
          pointerId: 1,
          button: 0,
          buttons: 1,
          clientX: x,
          clientY: y,
          bubbles: true,
        })

      const box = logo.getBoundingClientRect()
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2

      logo.dispatchEvent(pointerEvent('pointerdown', x, y))
      // past the 5px threshold, so the drag actually starts
      window.dispatchEvent(pointerEvent('pointermove', x + 40, y - 40))
      const duringDrag = draggable.style.translate
      window.dispatchEvent(pointerEvent('pointercancel', x + 40, y - 40))
      const afterCancel = draggable.style.translate

      // The gesture is over. Neither of these may still be treated as a drag:
      // the move must be ignored, and the up must not release a pointer that
      // no longer exists.
      window.dispatchEvent(pointerEvent('pointermove', x + 200, y - 200))
      window.dispatchEvent(pointerEvent('pointerup', x + 200, y - 200))

      return {
        errors,
        duringDrag,
        afterCancel,
        afterMove: draggable.style.translate,
      }
    })

    expect(result.errors).toEqual([])
    expect(result.duringDrag).not.toBe('')
    expect(result.afterMove).toBe(result.afterCancel)
  })
})
