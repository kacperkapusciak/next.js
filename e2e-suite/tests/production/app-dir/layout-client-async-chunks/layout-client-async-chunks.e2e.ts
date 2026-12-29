// Ported from test/production/app-dir/layout-client-async-chunks/layout-client-async-chunks.test.ts
import cheerio from 'cheerio'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// The layout and dashboard share a client reference, but only the dashboard
// renders the chart. Reaching that reference through async server imports must
// not make the dashboard's other client entries part of the layout.
test.describe('layout client chunks', () => {
  const variants = ['async', 'nested', 'cyclic', 'unrelated-cycle', 'static', 'mixed', 'unshared']
  const files: Record<string, ReturnType<typeof fileRef>> = {
    'next.config.ts': fileRef('next.config.ts'),
  }
  // Build all variants together, with distinct root layouts and client modules.
  for (const variant of variants) {
    const app = `app/${variant}/(root)`
    const lib = `app/${variant}/lib`
    files[app] = fileRef('app')
    files[lib] = fileRef('lib')
    if (variant === 'nested' || variant === 'cyclic') {
      files[`${lib}/data.ts`] = fileRef('variants/nested.ts')
    }
    if (variant === 'cyclic') {
      files[`${lib}/on-error.ts`] = fileRef('variants/cyclic.ts')
    }
    if (variant === 'static') {
      files[`${app}/layout.tsx`] = fileRef('variants/static-layout.tsx')
    }
    if (variant === 'mixed') {
      files[`${app}/layout.tsx`] = fileRef('variants/mixed-layout.tsx')
      files[`${lib}/intermediate.ts`] = fileRef('variants/mixed-intermediate.ts')
    }
    if (variant === 'unrelated-cycle' || variant === 'mixed') {
      files[`${app}/dashboard/[id]/page.tsx`] = fileRef('variants/unrelated-cycle-page.tsx')
    }
    if (variant === 'unshared') {
      files[`${app}/dashboard/[id]/page.tsx`] = fileRef('variants/unshared-page.tsx')
    }
  }
  const next = createNextApp({
    source: 'test/production/app-dir/layout-client-async-chunks/layout-client-async-chunks.test.ts',
    setup: { files },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function initialScripts(path: string) {
    const $ = cheerio.load(await (await fetch(next.url + path)).text())
    const sources = $('script[src]')
      .toArray()
      .map((element) => $(element).attr('src')!)
    expect(sources.length).toBeGreaterThan(0)
    return (
      await Promise.all(
        sources.map(async (source) => {
          const response = await fetch(new URL(source, next.url))
          expect(response.status).toBe(200)
          return response.text()
        })
      )
    ).join('\n')
  }

  for (const variant of variants) {
    test.describe(variant, () => {
      const path = `/${variant}`

      test('keeps required layout and home code without dashboard-only code', async ({
        browser,
      }) => {
        const scripts = await initialScripts(path)
        // Turbopack includes references discovered behind server-side import().
        // Webpack defers the unused helper, except when it shares the async group
        // with the sibling that the mixed layout renders.
        expect(scripts.includes('layout-analytics-marker')).toBe(isTurbopack || variant === 'mixed')
        expect(scripts.includes('home-counter-marker')).toBe(true)
        expect(scripts.includes('dashboard-chart-marker')).toBe(false)

        if (variant === 'mixed') {
          // The shared reference has direct and async ownership matches, while this
          // sibling is async-only. Unrelated dashboard async groups must stay out.
          expect(scripts.includes('async-only-marker')).toBe(true)
          expect(await (await fetch(next.url + path)).text()).toContain('async-only-marker')
          await openPage(browser, next, path)
          const asyncOnly = browser.locator('#async-only')
          await asyncOnly.waitFor({ timeout: 5_000 })
          await expect(asyncOnly).toHaveText('async-only-marker 0')
          await asyncOnly.click({ timeout: 5_000 })
          await expect(asyncOnly).toHaveText('async-only-marker 1', { timeout: 3_000 })
        }
      })

      test('retains dashboard-only code on the dashboard', async () => {
        const scripts = await initialScripts(`${path}/dashboard/test`)
        expect(scripts.includes('dashboard-chart-marker')).toBe(true)
        expect(scripts.includes('layout-analytics-marker')).toBe(
          isTurbopack || variant !== 'unshared'
        )
      })
    })
  }
})
