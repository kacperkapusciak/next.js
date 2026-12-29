// Ported from test/e2e/app-dir/app-root-params-getters/use-cache.test.ts
import { randomUUID } from 'node:crypto'
import { stripVTControlCharacters } from 'node:util'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp, fileRef, isNextDev } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectRedbox, overlay } from '../../../../support/overlay.ts'
import { assertNoConsoleErrors } from '../console-errors.util.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

/** `elementById(id).text()`: waits for a visible element, then reads it once. */
async function textOf(browser: Browser, id: string) {
  const element = browser.locator(`#${id}`)
  await element.waitFor({ timeout: 5_000 })
  return element.textContent()
}

const occurrences = (output: string, text: string) => output.split(text).length - 1

test.describe('app-root-param-getters - cache - at runtime', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/app-root-params-getters/use-cache.test.ts',
    setup: { files: fileRef('fixtures/use-cache-runtime') },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const getCliOutput = () => next.get<string>('cliOutput')

  // `browser.loadPage()`
  const loadPage = (browser: Browser, path: string) =>
    openPage(browser, next, path, { waitHydration: false })

  async function readSWR(key: string, roots: string) {
    const response = await fetch(`${next.url}/${roots}/swr?key=${key}`)
    const $ = cheerio.load(await response.text())
    expect(`${$('#lang').text()}/${$('#country-code').text()}`).toBe(roots)
    const value = $('#value').text()
    expect(Date.parse(value)).not.toBe(NaN)
    return value
  }

  async function revalidateSWR(key: string, roots: string) {
    const response = await fetch(`${next.url}/${roots}/swr/revalidate?key=${key}`, {
      method: 'POST',
    })
    expect(response.status).toBe(204)
  }

  test('should revalidate only the tagged root params', async () => {
    const key = randomUUID()
    const enValue = await readSWR(key, 'en/us')
    const frValue = await readSWR(key, 'fr/ca')
    expect(enValue).not.toBe(frValue)

    await revalidateSWR(key, 'en/us')
    // TODO: Restore this assertion on deploy when tag revalidation supports
    // stale-while-revalidate for remote cache entries.
    if (!isNextDeploy) {
      expect(await readSWR(key, 'en/us')).toBe(enValue)
    }
    expect(await readSWR(key, 'fr/ca')).toBe(frValue)
    await expect(async () => {
      expect(Date.parse(await readSWR(key, 'en/us'))).toBeGreaterThan(Date.parse(enValue))
    }).toPass({ timeout: 3_000, intervals: [500] })
    expect(await readSWR(key, 'fr/ca')).toBe(frValue)
  })

  test(
    'should deduplicate background revalidation separately for each root pair',
    { skip: forceGate('!deploy') },
    async () => {
      const key = randomUUID()
      const roots = ['en/us', 'fr/ca']
      const values = await Promise.all(roots.map((root) => readSWR(key, root)))
      await Promise.all(roots.map((root) => revalidateSWR(key, root)))
      const outputIndex = (await getCliOutput()).length
      const getOutput = async () =>
        stripVTControlCharacters((await getCliOutput()).slice(outputIndex))
          .split('\n')
          .filter((line) => !line.includes(' Cache '))
          .join('\n')

      // Complete the triggering responses before more requests read the stale
      // entries.
      expect(await Promise.all(roots.map((root) => readSWR(key, root)))).toEqual(values)
      expect(await Promise.all(roots.map((root) => readSWR(key, root)))).toEqual(values)

      await expect(async () => {
        const output = await getOutput()
        for (const root of roots) {
          expect(occurrences(output, `swr start ${key} ${root}`)).toBe(1)
          expect(occurrences(output, `swr finish ${key} ${root}`)).toBe(1)
        }
      }).toPass({ timeout: 3_000, intervals: [500] })
      for (const [index, root] of roots.entries()) {
        await expect(async () => {
          expect(Date.parse(await readSWR(key, root))).toBeGreaterThan(Date.parse(values[index]))
        }).toPass({ timeout: 3_000, intervals: [500] })
        expect(occurrences(await getOutput(), `swr start ${key} ${root}`)).toBe(1)
        expect(occurrences(await getOutput(), `swr finish ${key} ${root}`)).toBe(1)
      }
    }
  )

  if (isNextDev) {
    test('should allow using root params within a "use cache" - dev', async ({ browser }) => {
      await openPage(browser, next, '/en/us/use-cache')
      await overlay(browser).waitForNoRedbox()
      expect(await textOf(browser, 'param')).toBe('en us')
    })

    test('should error when using root params within `unstable_cache` - dev', async ({
      browser,
    }) => {
      await openPage(browser, next, '/en/us/unstable_cache')
      await expectRedbox(
        browser,
        `
       {
         "description": "Route /[lang]/[countryCode]/unstable_cache used \`import('next/root-params').lang()\` inside \`unstable_cache\`. This is not supported. Use \`"use cache"\` instead.",
         "environmentLabel": "Server",
         "label": "Runtime Error",
         "source": "app/[lang]/[countryCode]/unstable_cache/page.tsx (33:28) @ uncachedGetParams
       > 33 |   return { lang: await lang(), countryCode: await countryCode() }
            |                            ^",
         "stack": [
           "uncachedGetParams app/[lang]/[countryCode]/unstable_cache/page.tsx (33:28)",
           "Runtime app/[lang]/[countryCode]/unstable_cache/page.tsx (17:22)",
         ],
       }
      `
      )
    })

    test('should error when using root params in "use cache" nested inside unstable_cache - dev', async ({
      browser,
    }) => {
      await openPage(browser, next, '/en/us/nested-in-unstable_cache')
      await expectRedbox(
        browser,
        `
       {
         "description": "Route /[lang]/[countryCode]/nested-in-unstable_cache used \`import('next/root-params').lang()\` inside \`"use cache"\` nested within \`unstable_cache\`. Root params are not available in this context.",
         "environmentLabel": "Cache",
         "label": "Runtime Error",
         "source": "app/[lang]/[countryCode]/nested-in-unstable_cache/page.tsx (29:28) @ getCachedParams
       > 29 |   return { lang: await lang(), countryCode: await countryCode() }
            |                            ^",
         "stack": [
           "getCachedParams app/[lang]/[countryCode]/nested-in-unstable_cache/page.tsx (29:28)",
         ],
       }
      `
      )
    })
  } else {
    test('should allow using root params within a "use cache" - start', async ({ browser }) => {
      await openPage(browser, next, '/en/us/use-cache')
      expect(await textOf(browser, 'param')).toBe('en us')
    })

    test('should create separate cache entries for different root params', async ({ browser }) => {
      await openPage(browser, next, '/en/us/use-cache')
      expect(await textOf(browser, 'param')).toBe('en us')
      const enRandom = await textOf(browser, 'random')

      await loadPage(browser, '/fr/ca/use-cache')
      expect(await textOf(browser, 'param')).toBe('fr ca')
      const frRandom = await textOf(browser, 'random')

      // Different root params must produce different cache entries.
      expect(enRandom).not.toBe(frRandom)

      // Each entry must be individually cached (same random on revisit).
      await loadPage(browser, '/en/us/use-cache')
      expect(await textOf(browser, 'random')).toBe(enRandom)

      await loadPage(browser, '/fr/ca/use-cache')
      expect(await textOf(browser, 'random')).toBe(frRandom)
    })

    test('should resume with the same cached data that was prerendered', async ({ browser }) => {
      await openPage(browser, next, '/en/us/use-cache-resume', {
        pushErrorAsConsoleLog: true,
      })

      expect(await textOf(browser, 'random')).toBeTruthy()

      await expect(async () => {
        expect(await textOf(browser, 'dynamic')).toBe('dynamic')
      }).toPass({ timeout: 3_000, intervals: [500] })

      // If the Resume Data Cache lookup missed during the resume (e.g. due
      // to a key mismatch caused by root params), the "use cache" function
      // would re-execute and produce a different random value than the one
      // in the prerendered shell, causing a hydration error.
      await assertNoConsoleErrors(browser)
    })

    test('should handle conditional root param reads based on arguments', async ({ browser }) => {
      await openPage(browser, next, '/en/us/maybe-reads-root-param')

      expect(await textOf(browser, 'with-lang-value')).toBe('en')
      expect(await textOf(browser, 'without-lang-value')).toBe('null')
      const enWithRandom = await textOf(browser, 'with-lang-random')
      const enWithoutRandom = await textOf(browser, 'without-lang-random')

      await loadPage(browser, '/fr/ca/maybe-reads-root-param')

      expect(await textOf(browser, 'with-lang-value')).toBe('fr')
      expect(await textOf(browser, 'without-lang-value')).toBe('null')
      const frWithRandom = await textOf(browser, 'with-lang-random')
      const frWithoutRandom = await textOf(browser, 'without-lang-random')

      // Different root params produce different cache entries.
      expect(frWithRandom).not.toBe(enWithRandom)

      // The without-lang call doesn't read lang, but after
      // knownRootParamsByFunctionId grows, the key includes lang too, so
      // different root params still produce different entries.
      expect(frWithoutRandom).not.toBe(enWithoutRandom)

      // Revisit to confirm cache hits.
      await loadPage(browser, '/en/us/maybe-reads-root-param')
      expect(await textOf(browser, 'with-lang-random')).toBe(enWithRandom)
      expect(await textOf(browser, 'without-lang-random')).toBe(enWithoutRandom)

      await loadPage(browser, '/fr/ca/maybe-reads-root-param')
      expect(await textOf(browser, 'with-lang-random')).toBe(frWithRandom)
      expect(await textOf(browser, 'without-lang-random')).toBe(frWithoutRandom)
    })

    test('should handle root param reads introduced after revalidation', async ({ browser }) => {
      await openPage(browser, next, '/en/us/conditional-on-another-cache')

      // Reset the flag in case a previous test attempt left it enabled.
      if ((await textOf(browser, 'lang-value')) !== 'null') {
        await browser.locator('#disable-flag').click({ timeout: 5_000 })
        await expect(async () => {
          expect(await textOf(browser, 'lang-value')).toBe('null')
        }).toPass({ timeout: 3_000, intervals: [500] })
      }

      // Before the flag is enabled, lang is not read on any route.
      await loadPage(browser, '/fr/ca/conditional-on-another-cache')
      expect(await textOf(browser, 'lang-value')).toBe('null')

      // Enable the flag and revalidate (staying on the fr/ca page).
      await browser.locator('#enable-flag').click({ timeout: 5_000 })

      await expect(async () => {
        expect(await textOf(browser, 'lang-value')).toBe('fr')
      }).toPass({ timeout: 3_000, intervals: [500] })

      // Wait for the cache to settle by verifying the random value is
      // stable across two consecutive loads.
      let frRandom: string | null = ''
      await expect(async () => {
        await loadPage(browser, '/fr/ca/conditional-on-another-cache')
        frRandom = await textOf(browser, 'random')
        await loadPage(browser, '/fr/ca/conditional-on-another-cache')
        expect(await textOf(browser, 'random')).toBe(frRandom)
      }).toPass({ timeout: 3_000, intervals: [500] })

      // Different root params must now produce different entries because
      // lang is being read.
      await loadPage(browser, '/en/us/conditional-on-another-cache')

      expect(await textOf(browser, 'lang-value')).toBe('en')
      const enRandom = await textOf(browser, 'random')
      expect(enRandom).not.toBe(frRandom)

      // Revisit fr/ca to confirm cache hit.
      await loadPage(browser, '/fr/ca/conditional-on-another-cache')
      expect(await textOf(browser, 'random')).toBe(frRandom)
    })

    test('should handle root param reads conditional on another root param value', async ({
      browser,
    }) => {
      // Visit en/us first — reads both lang and countryCode.
      await openPage(browser, next, '/en/us/conditional-on-root-param')

      expect(await textOf(browser, 'lang-value')).toBe('en')
      expect(await textOf(browser, 'country-code-value')).toBe('us')
      const enUsRandom = await textOf(browser, 'random')

      // Visit en/gb — also reads both. Must produce a different entry because
      // countryCode differs.
      await loadPage(browser, '/en/gb/conditional-on-root-param')

      expect(await textOf(browser, 'lang-value')).toBe('en')
      expect(await textOf(browser, 'country-code-value')).toBe('gb')
      const enGbRandom = await textOf(browser, 'random')
      expect(enGbRandom).not.toBe(enUsRandom)

      // Visit fr/ca — only reads lang (not countryCode), but
      // knownRootParamsByFunctionId already includes countryCode from the en
      // visits. The key is more specific than needed, which is safe.
      await loadPage(browser, '/fr/ca/conditional-on-root-param')

      expect(await textOf(browser, 'lang-value')).toBe('fr')
      expect(await textOf(browser, 'country-code-value')).toBe('null')
      const frCaRandom = await textOf(browser, 'random')
      expect(frCaRandom).not.toBe(enUsRandom)
      expect(frCaRandom).not.toBe(enGbRandom)

      // Revisit all three to confirm cache hits.
      await loadPage(browser, '/en/us/conditional-on-root-param')
      expect(await textOf(browser, 'random')).toBe(enUsRandom)

      await loadPage(browser, '/en/gb/conditional-on-root-param')
      expect(await textOf(browser, 'random')).toBe(enGbRandom)

      await loadPage(browser, '/fr/ca/conditional-on-root-param')
      expect(await textOf(browser, 'random')).toBe(frCaRandom)
    })

    if (!isNextDeploy) {
      test('should error when using root params within `unstable_cache` - start', async () => {
        await (await fetch(next.url + '/en/us/unstable_cache')).text()
        expect(await getCliOutput()).toContain(
          "Error: Route /[lang]/[countryCode]/unstable_cache used `import('next/root-params').lang()` inside `unstable_cache`"
        )
      })

      test('should error when using root params in "use cache" nested inside unstable_cache - start', async () => {
        await (await fetch(next.url + '/en/us/nested-in-unstable_cache')).text()
        expect(await getCliOutput()).toContain(
          'Error: Route /[lang]/[countryCode]/nested-in-unstable_cache used `import(\'next/root-params\').lang()` inside `"use cache"` nested within `unstable_cache`. Root params are not available in this context.'
        )
      })
    }
  }
})
