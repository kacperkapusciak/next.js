// Ported from test/e2e/app-dir/param-matching-root-params/param-matching-root-params.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate, gate } from '../../../../support/gate.ts'
import { createNextApp, type NextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextStart = process.env.NEXT_TEST_MODE === 'start'

async function render$(next: NextApp, path: string) {
  return cheerio.load(await (await fetch(next.url + path)).text())
}

test.describe('param-matching-root-params', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/param-matching-root-params/param-matching-root-params.test.ts',
    setup: { env: { CAPTURE_QUERY_CONTRACT: isNextStart ? '1' : '' } },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('resolves both cached and uncached reads for a build-time example', async () => {
    const $ = await render$(next, '/en')
    expect($('#direct-lang').text()).toBe('en')
    expect($('#cached-lang').text()).toBe('locale:EN')
  })

  test.each(['fr', 'de'])('resolves cached computations for novel root %s', async (language) => {
    const $ = await render$(next, `/${language}`)
    expect($('#direct-lang').text()).toBe(language)
    expect($('#cached-lang').text()).toBe(`locale:${language.toUpperCase()}`)
  })

  test('does not retain placeholder-derived content or another root in the cache', async () => {
    for (const language of ['it', 'nl', 'it', 'en']) {
      const $ = await render$(next, `/${language}`)
      expect($('#direct-lang').text()).toBe(language)
      expect($('#cached-lang').text()).toBe(`locale:${language.toUpperCase()}`)
    }
  })

  test('agrees after navigation across roots and after refresh', async ({ browser }) => {
    await openPage(browser, next, '/en')
    await browser.locator('a[href="/fr"]').first().click({ timeout: 5_000 })
    await browser.locator('#direct-lang[data-language="fr"]').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#direct-lang[data-language="fr"]').first()).toHaveText('fr')
    await browser.locator('#cached-lang').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#cached-lang').first()).toHaveText('locale:FR')
    await browser.reload()
    await browser.locator('#cached-lang').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#cached-lang').first()).toHaveText('locale:FR')
    await browser.locator('a[href="/de"]').first().click({ timeout: 5_000 })
    await browser.locator('#direct-lang[data-language="de"]').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#direct-lang[data-language="de"]').first()).toHaveText('de')
    await browser.locator('#cached-lang').first().waitFor({ timeout: 5_000 })
    await expect(browser.locator('#cached-lang').first()).toHaveText('locale:DE')
  })

  test('propagates unresolved root reads through nested cache fills', async () => {
    for (const language of ['en', 'fr', 'de', 'fr']) {
      const $ = await render$(next, `/${language}/nested`)
      expect($('#nested-lang').text()).toBe(`nested:${language.toUpperCase()}`)
    }
  })

  // Dev renders requests dynamically rather than serving and regenerating
  // fallback shells. This exercises ordinary production revalidation.
  test(
    'keeps novel roots isolated after fallback invalidation',
    { skip: forceGate('!dev') },
    async () => {
      const $before = await render$(next, '/en/nested')
      const originalVersion = $before('#shell-version').text()
      expect(originalVersion).not.toBe('')

      const response = await fetch(next.url + '/revalidate', { method: 'POST' })
      expect(response.status).toBe(204)

      // Expiring the tagged data forces a fresh fill for a novel language,
      // rather than serving the shell produced at build time.
      const $ = await render$(next, '/it/nested')
      const regeneratedVersion = $('#shell-version').text()
      expect(regeneratedVersion).not.toBe('')
      expect(regeneratedVersion).not.toBe(originalVersion)
      expect($('#shell-version').closest('[hidden]').length).toBe(0)
      expect($('#nested-lang').text()).toBe('nested:IT')
      expect($('#direct-lang').text()).toBe('it')

      const hasGenericFallbackShell = await gate(next, '!deploy')
      if (hasGenericFallbackShell) {
        // Locally, unknown roots share the generic fallback shell. Deployment
        // adapters may vary the shell on the concrete root query key instead.
        expect($('#nested-pending').length).toBe(1)
        expect($('#outer-pending').length).toBe(1)
        expect($('#nested-lang').closest('[hidden]').length).toBe(1)
        expect($('#cache-prefix').closest('[hidden]').length).toBe(1)
      }

      // A different root must never reuse root-dependent cached content. Local
      // production also guarantees that both roots share the generic shell;
      // deployment adapters may generate root-specific static HTML instead.
      const $other = await render$(next, '/nl/nested')
      expect($other('#shell-version').text()).not.toBe('')
      if (hasGenericFallbackShell) {
        expect($other('#shell-version').text()).toBe(regeneratedVersion)
      }
      expect($other('#nested-lang').text()).toBe('nested:NL')
      expect($other('#direct-lang').text()).toBe('nl')

      const $again = await render$(next, '/it/nested')
      expect($again('#shell-version').text()).not.toBe('')
      expect($again('#nested-lang').text()).toBe('nested:IT')
      expect($again('#direct-lang').text()).toBe('it')
    }
  )

  // Inspect the real build's adapter output locally. The behavioral tests above
  // also run in deploy mode, where these build artifacts are not available.
  test(
    'emits a servable root fallback with the exact query keys routing forwards',
    { skip: forceGate('start') },
    async () => {
      const contract = await next.call<any>('readJSON', 'query-contract.json')
      const route = contract.routes.find(({ source }: { source: string }) => source === '/[lang]')
      expect(route).toBeDefined()
      const forwardedKeys = Array.from(
        new URL(route.destination, 'https://example.test').searchParams.keys()
      )
      expect(forwardedKeys).toEqual(['nxtPlang'])

      const output = contract.prerenders.find(
        ({ pathname }: { pathname: string }) => pathname === '/[lang]'
      )
      expect(output).toMatchObject({
        hasFallback: true,
        allowQuery: forwardedKeys,
      })

      const dataOutput = contract.prerenders.find(
        ({ pathname }: { pathname: string }) => pathname === '/[lang].rsc'
      )
      expect(dataOutput).toMatchObject({ allowQuery: forwardedKeys })

      const segmentOutputs = contract.prerenders.filter(({ pathname }: { pathname: string }) =>
        pathname.startsWith('/[lang].segments/')
      )
      expect(segmentOutputs.length).toBeGreaterThan(0)
      for (const segmentOutput of segmentOutputs) {
        expect(segmentOutput.allowQuery).toEqual(forwardedKeys)
      }
    }
  )
})
