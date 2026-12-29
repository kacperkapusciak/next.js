// Ported from test/e2e/app-dir/app-a11y/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app a11y features', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-a11y/index.test.ts',
    setup: { packageJson: {} },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('route announcer', () => {
    async function expectAnnouncement(browser: Browser, text: string) {
      await expect
        .poll(
          () =>
            browser.evaluate(
              () =>
                document
                  .querySelector('next-route-announcer')
                  ?.shadowRoot?.getElementById('__next-route-announcer__')?.textContent ?? null
            ),
          { timeout: 3000 }
        )
        .toBe(text)
    }

    test('should not announce the initial title', async ({ browser }) => {
      await openPage(browser, next, '/page-with-h1')
      await expectAnnouncement(browser, '')
    })

    test('should announce document.title changes', async ({ browser }) => {
      await openPage(browser, next, '/page-with-h1')
      await browser.locator('#page-with-title').click()
      await expectAnnouncement(browser, 'page-with-title')
    })

    test('should announce h1 changes', async ({ browser }) => {
      await openPage(browser, next, '/page-with-h1')
      await browser.locator('#noop-layout-page-1').click()
      await expectAnnouncement(browser, 'noop-layout/page-1')
    })

    test('should announce the pathname when the page has no title or heading text', async ({
      browser,
    }) => {
      await openPage(browser, next, '/page-without-title')
      await expectAnnouncement(browser, '')

      await browser.locator('#page-with-empty-h1').click()
      await browser.locator('#empty-heading').waitFor({ timeout: 10_000 })
      await expect(browser).toHaveURL(/\?from=link#empty-heading$/, { timeout: 3000 })
      await expectAnnouncement(browser, '/page-with-empty-h1')

      await browser.locator('#page-without-title').click()
      await browser.locator('#untitled-page').waitFor({ timeout: 10_000 })
      await expectAnnouncement(browser, '/page-without-title')
    })

    test('should announce route changes when h1 changes inside an inner layout', async ({
      browser,
    }) => {
      await openPage(browser, next, '/noop-layout/page-1')
      await browser.locator('#noop-layout-page-2').click()
      await expectAnnouncement(browser, 'noop-layout/page-2')
    })

    test.each(['replace', 'reparent'] as const)(
      'should replace a translated announcement and continue announcing on client navigations (%s)',
      async (mode, { browser }) => {
        await openPage(browser, next, '/page-without-title')
        await browser.locator('#page-with-title').click()
        await expectAnnouncement(browser, 'page-with-title')

        await browser.evaluate((mutationMode: 'replace' | 'reparent') => {
          const announcer = document
            .querySelector('next-route-announcer')
            ?.shadowRoot?.getElementById('__next-route-announcer__')
          if (!announcer) throw new Error('Expected the route announcer')
          const text = document.createTreeWalker(announcer, NodeFilter.SHOW_TEXT).nextNode()
          if (!(text instanceof Text)) throw new Error('Expected announcement text')

          // Simulate the DOM rewrite performed by Chrome Translate without
          // depending on the browser UI or a network translation service.
          const wrapper = document.createElement('font')
          const translation = document.createElement('font')
          wrapper.appendChild(translation)
          text.replaceWith(wrapper)
          if (mutationMode === 'reparent') {
            text.data = 'Translated title'
            translation.appendChild(text)
          } else {
            translation.textContent = 'Translated title'
          }
          announcer.dataset.testTranslated = 'true'
          return null
        }, mode)
        await expectAnnouncement(browser, 'Translated title')

        await browser.locator('#page-without-title').click()
        await browser.locator('#untitled-page').waitFor({ timeout: 10_000 })
        await expect(browser.locator('#untitled-page')).toHaveText('Untitled page')
        await expectAnnouncement(browser, '/page-without-title')
        expect(
          await browser.evaluate(() =>
            Boolean(
              document
                .querySelector('next-route-announcer')
                ?.shadowRoot?.getElementById('__next-route-announcer__')
                ?.querySelector('font')
            )
          )
        ).toBe(false)
        expect(
          await browser.locator('#__next-route-announcer__').getAttribute('data-test-translated')
        ).toBe('true')

        await browser.locator('#page-with-title').click()
        await expectAnnouncement(browser, 'page-with-title')
      }
    )
  })
})
