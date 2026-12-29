// Ported from test/e2e/legacy-link-behavior/index.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { browserLogs, openPage } from '../../../support/open.ts'
import type { NextInstance } from '../../../../test/lib/e2e-utils/index.ts'
import { expectRedbox, loadRepoHelper, overlay, overlayBrowser } from '../../../support/overlay.ts'

const { createRedboxSnapshot } = await loadRepoHelper<
  typeof import('../../../../test/lib/add-redbox-matchers.ts')
>('test/lib/add-redbox-matchers.ts')

test.describe('Link with legacyBehavior', () => {
  const next = createNextApp({
    source: 'test/e2e/legacy-link-behavior/index.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test.describe('if the child is an <a> tag', () => {
    test('forwards the href attribute', async () => {
      const $ = await render$('/')
      const $a = $('a[href="/about"]')

      expect($a.text()).toBe('About')
      expect($a.attr('href')).toBe('/about')
    })

    test('navigates correctly', async ({ browser }) => {
      await openPage(browser, next, '/')
      await browser.locator('a[href="/about"]').first().click()
      await browser.locator('#about-page').waitFor({ timeout: 5_000 })
      await expect(browser.locator('#about-page')).toHaveText('About Page')
    })
  })

  test('works if the child is a number', async ({ browser }) => {
    await openPage(browser, next, '/child-is-a-number')
    await browser.locator('a[href="/about"]').first().click()
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('About Page')
  })

  test('works if the child is a string', async ({ browser }) => {
    await openPage(browser, next, '/child-is-a-string')
    await browser.locator('a[href="/about"]').first().click()
    await browser.locator('h1').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('About Page')
  })

  test('errors when calling onClick without the event', async ({ browser }) => {
    await openPage(browser, next, '/invalid-onclick')
    await expect(browser.locator('#errors')).toHaveText('0')
    await browser.locator('#custom-button').click()
    await expect(browser.locator('#errors')).toHaveText('1')
  })

  test('should show a deprecation warning', async ({ browser }) => {
    await openPage(browser, next, '/', { recordLogs: true })

    await expect(async () => {
      const logs = await browserLogs(browser)
      const errors = logs.filter((log) => log.source === 'error')

      if (isNextDev) {
        expect(errors).toEqual([
          {
            message:
              '`legacyBehavior` is deprecated and will be removed in a future release. A codemod is available to upgrade your components:\n\n' +
              'npx @next/codemod@latest new-link .\n\n' +
              'Learn more: https://nextjs.org/docs/app/building-your-application/upgrading/codemods#remove-a-tags-from-link-components',
            source: 'error',
          },
        ])
      } else {
        expect(errors).toEqual([])
      }
    }).toPass({ timeout: 3_000 })
  })

  test.describe('passHref', () => {
    const expectHrefToBeForwardedInSSR = async (path: string) => {
      const $ = await render$(path)
      const $a = $('a[href="/about"]')
      expect($a.text()).toBe('About')
      expect($a.attr('href')).toBe('/about')
    }

    const expectLinkClickToNavigate = async (browser: Browser, path: string) => {
      await openPage(browser, next, path)

      if (isNextDev) {
        // We expect a deprecation warning (in a collapsed redbox), but no other errors (e.g. no errors thrown by Link)
        await overlay(browser).openRedbox()
        expect(
          await createRedboxSnapshot(overlayBrowser(browser), next as unknown as NextInstance)
        ).toEqual(
          expect.objectContaining({
            label: 'Console Error',
            description: expect.stringContaining(
              `\`legacyBehavior\` is deprecated and will be removed in a future release.`
            ),
          })
        )
        await browser
          .locator('nextjs-portal [aria-labelledby="nextjs__container_errors_label"]')
          .press('Escape') // Close redbox so we can click the link
      }

      await browser.locator('a[href="/about"]').first().click()

      await browser.locator('h1').first().waitFor({ timeout: 5_000 })
      await expect(browser.locator('h1').first()).toHaveText('About Page')
    }

    test.describe('with no prefech config', () => {
      test('forwards the href attribute', async () => {
        await expectHrefToBeForwardedInSSR('/passHref/default')
      })

      test('navigates correctly (failing)', async ({ browser }) => {
        if (isNextDev) {
          // FIXME(NAR-876): false positive due to debug info blocking the child
          // await expectLinkClickToNavigate(browser, '/passHref/default')

          await openPage(browser, next, '/passHref/default')
          await expectRedbox(
            browser,
            `
           {
             "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
             "environmentLabel": null,
             "label": "Runtime Error",
             "source": "app/passHref/default/page.tsx (7:7) @ Page
           >  7 |       <Link href="/about" legacyBehavior passHref>
                |       ^",
             "stack": [
               "Page app/passHref/default/page.tsx (7:7)",
             ],
           }
          `
          )
        } else {
          await expectLinkClickToNavigate(browser, '/passHref/default')
        }
      })
    })

    test.describe('with runtime prefetch', () => {
      test('forwards the href attribute', async () => {
        await expectHrefToBeForwardedInSSR('/passHref/runtime')
      })

      test('navigates correctly (failing)', async ({ browser }) => {
        if (isNextDev) {
          // FIXME(NAR-876): false positive due to debug info blocking the child
          // await expectLinkClickToNavigate(browser, '/passHref/runtime')

          await openPage(browser, next, '/passHref/runtime')
          await expectRedbox(
            browser,
            `
           {
             "description": "\`<Link legacyBehavior>\` received a direct child that is either a Server Component, or JSX that was loaded with React.lazy(). This is not supported. Either remove legacyBehavior, or make the direct child a Client Component that renders the Link's \`<a>\` tag.",
             "environmentLabel": null,
             "label": "Runtime Error",
             "source": "app/passHref/runtime/page.tsx (9:7) @ Page
           >  9 |       <Link href="/about" legacyBehavior passHref>
                |       ^",
             "stack": [
               "Page app/passHref/runtime/page.tsx (9:7)",
             ],
           }
          `
          )
        } else {
          await expectLinkClickToNavigate(browser, '/passHref/runtime')
        }
      })
    })

    test.describe('in dynamic code', () => {
      test('forwards the href attribute', async () => {
        await expectHrefToBeForwardedInSSR('/passHref/dynamic')
      })

      test('navigates correctly', async ({ browser }) => {
        await expectLinkClickToNavigate(browser, '/passHref/dynamic')
      })
    })
  })
})
