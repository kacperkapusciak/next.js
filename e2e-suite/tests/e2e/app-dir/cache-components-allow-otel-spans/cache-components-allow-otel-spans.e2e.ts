// Ported from test/e2e/app-dir/cache-components-allow-otel-spans/cache-components-allow-otel-spans.test.ts
// Sandbox: fresh
import { readFileSync } from 'node:fs'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { gate } from '../../../../support/gate.ts'
import { createNextApp, isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectCollapsedRedbox, overlay } from '../../../../support/overlay.ts'

const { dependencies } = JSON.parse(
  readFileSync(
    new URL(
      '../../../../../test/e2e/app-dir/cache-components-allow-otel-spans/package.json',
      import.meta.url
    ),
    'utf8'
  )
)

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

/** The first visible match, which is what the old `elementByCss()` waited for. */
async function visibleElement(browser: Browser, selector: string) {
  const element = browser.locator(`${selector}:visible`).first()
  await element.waitFor({ timeout: 5_000 })
  return element
}

test.describe('cache-components OTEL spans', () => {
  const next = createNextApp({
    source:
      'test/e2e/app-dir/cache-components-allow-otel-spans/cache-components-allow-otel-spans.test.ts',
    setup: {
      dependencies,
      // This test sometimes takes longer than the default timeout, extending it bit longer
      // to avoid flakiness.
      startServerTimeout: 15_000,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (isNextDev) {
    test('should allow creating spans during cache component validation without triggering sync IO bailouts - inside a Cache Component - with a novel slug', async ({
      browser,
    }) => {
      await openPage(browser, next, '/novel/cache')
      if (isTurbopack) {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Cache",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ <anonymous>
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "<anonymous> app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "Page <anonymous>",
           ],
         }
        `
        )
      } else {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Cache",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ eval
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "eval app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "Page <anonymous>",
           ],
         }
        `
        )
      }

      // Ideally we would assert the cached/loading status of each test case in dev but there are bugs with warmup renders that make this racey
      // For now we just assert that we actually get the non-zero span ids.
      const t7 = await visibleElement(browser, '#t7 .span')
      expect(parseInt((await t7.textContent())!)).not.toEqual(0)

      const t8 = await visibleElement(browser, '#t8 .span')
      expect(parseInt((await t8.textContent())!)).not.toEqual(0)

      console.log('t7', await t7.textContent())
      console.log('t8', await t8.textContent())
    })
    test('should allow creating spans during cache component validation without triggering sync IO bailouts - inside a Cache Component - with a generated slug', async ({
      browser,
    }) => {
      // Dev has no build-time page artifact; this case exercises the generated
      // slug.
      await openPage(browser, next, '/prerendered/cache')
      if (isTurbopack) {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Cache",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ <anonymous>
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "<anonymous> app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "Page <anonymous>",
           ],
         }
        `
        )
      } else {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Cache",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ eval
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "eval app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "Page <anonymous>",
           ],
         }
        `
        )
      }

      // Ideally we would assert the cached/loading status of each test case in dev but there are bugs with warmup renders that make this racey
      // For now we just assert that we actually get the non-zero span ids.
      const t7 = await visibleElement(browser, '#t7 .span')
      expect(parseInt((await t7.textContent())!)).not.toEqual(0)

      const t8 = await visibleElement(browser, '#t8 .span')
      expect(parseInt((await t8.textContent())!)).not.toEqual(0)

      console.log('t7', await t7.textContent())
      console.log('t8', await t8.textContent())
    })
    test('should allow creating spans during cache component validation without triggering sync IO bailouts - inside a Server Component - with a novel slug', async ({
      browser,
    }) => {
      await openPage(browser, next, '/novel/server')
      if (isTurbopack) {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Prerender",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ <anonymous>
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "<anonymous> app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "CachedInnerTraceActiveSpan app/traced-work.tsx (104:9)",
             "Page app/[slug]/server/page.tsx (36:7)",
           ],
         }
        `
        )
      } else {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Prerender",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ eval
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "eval app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "CachedInnerTraceActiveSpan app/traced-work.tsx (104:9)",
             "Page app/[slug]/server/page.tsx (36:7)",
           ],
         }
        `
        )
      }

      // Ideally we would assert the cached/loading status of each test case in dev but there are bugs with warmup renders that make this racey
      // For now we just assert that we actually get the non-zero span ids.
      const t7 = await visibleElement(browser, '#t7 .span')
      expect(parseInt((await t7.textContent())!)).not.toEqual(0)

      const t8 = await visibleElement(browser, '#t8 .span')
      expect(parseInt((await t8.textContent())!)).not.toEqual(0)

      console.log('t7', await t7.textContent())
      console.log('t8', await t8.textContent())
    })
    test('should allow creating spans during cache component validation without triggering sync IO bailouts - inside a Server Component - with a generated slug', async ({
      browser,
    }) => {
      // Dev has no build-time page artifact; this case exercises the generated
      // slug.
      await openPage(browser, next, '/prerendered/server')
      if (isTurbopack) {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Prerender",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ <anonymous>
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "<anonymous> app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "CachedInnerTraceActiveSpan app/traced-work.tsx (104:9)",
             "Page app/[slug]/server/page.tsx (36:7)",
           ],
         }
        `
        )
      } else {
        await expectCollapsedRedbox(
          browser,
          `
         {
           "description": "A Cache Function (\`use cache\`) was passed to startActiveSpan which means it will receive a Span argument with a possibly random ID on every invocation leading to cache misses. Provide a wrapping function around the Cache Function that does not forward the Span argument to avoid this issue.",
           "environmentLabel": "Prerender",
           "label": "Console Error",
           "source": "app/traced-work.tsx (26:19) @ eval
         > 26 |     return tracer.startActiveSpan('span-active-span', fn)
              |                   ^",
           "stack": [
             "eval app/traced-work.tsx (26:19)",
             "Inner app/traced-work.tsx (97:26)",
             "CachedInnerTraceActiveSpan app/traced-work.tsx (104:9)",
             "Page app/[slug]/server/page.tsx (36:7)",
           ],
         }
        `
        )
      }

      // Ideally we would assert the cached/loading status of each test case in dev but there are bugs with warmup renders that make this racey
      // For now we just assert that we actually get the non-zero span ids.
      const t7 = await visibleElement(browser, '#t7 .span')
      expect(parseInt((await t7.textContent())!)).not.toEqual(0)

      const t8 = await visibleElement(browser, '#t8 .span')
      expect(parseInt((await t8.textContent())!)).not.toEqual(0)

      console.log('t7', await t7.textContent())
      console.log('t8', await t8.textContent())
    })
    test('keeps span diagnostics in the runtime stage when no slug is generated', async ({
      browser,
    }) => {
      await openPage(browser, next, '/runtime/novel')
      await overlay(browser).openRedbox()
      expect(await overlay(browser).getRedboxDescription()).toContain(
        'A Cache Function (`use cache`) was passed to startActiveSpan'
      )
      expect(await overlay(browser).getRedboxEnvironmentLabel()).toBe('Prefetch')

      for (const id of ['t7', 't8']) {
        const spanId = await (await visibleElement(browser, `#${id} .span`)).textContent()
        expect(parseInt(spanId!, 10)).toBeGreaterThan(0)
      }
    })
  } else {
    test('should allow creating Spans during prerendering during the build - inside a Cache Components', async ({
      browser,
    }) => {
      await openPage(browser, next, '/prerendered/cache')
      {
        const t7 = await visibleElement(browser, '#t7 .span')
        // the span was prerendered during the build
        expect(parseInt((await t7.textContent())!)).toEqual(0)
        const t8 = await visibleElement(browser, '#t8 .span')
        // the span was prerendered during the build
        expect(parseInt((await t8.textContent())!)).toEqual(0)

        // load again
        await openPage(browser, next, '/prerendered/cache', { waitHydration: false })
        const t7again = await visibleElement(browser, '#t7 .span')
        // the span was prerendered during the build
        expect(parseInt((await t7again.textContent())!)).toEqual(0)
        const t8again = await visibleElement(browser, '#t8 .span')
        // the span was prerendered during the build
        expect(parseInt((await t8again.textContent())!)).toEqual(0)
      }

      {
        await openPage(browser, next, '/prerendered/server', { waitHydration: false })
        const t7 = await visibleElement(browser, '#t7 .span')
        // the span was prerendered during the build
        expect(parseInt((await t7.textContent())!)).toEqual(0)
        const t8 = await visibleElement(browser, '#t8 .span')
        // the span was prerendered during the build
        expect(parseInt((await t8.textContent())!)).toEqual(0)

        // load again
        await openPage(browser, next, '/prerendered/server', { waitHydration: false })
        const t7again = await visibleElement(browser, '#t7 .span')
        // the span was prerendered during the build
        expect(parseInt((await t7again.textContent())!)).toEqual(0)
        const t8again = await visibleElement(browser, '#t8 .span')
        // the span was prerendered during the build
        expect(parseInt((await t8again.textContent())!)).toEqual(0)
      }

      {
        await openPage(browser, next, '/prerendered/fallback', { waitHydration: false })
        const t7 = await visibleElement(browser, '#t7 .span')
        // the span was prerendered during the build
        expect(parseInt((await t7.textContent())!)).toEqual(0)
        const t8 = await visibleElement(browser, '#t8 .span')
        // the span was prerendered during the build
        expect(parseInt((await t8.textContent())!)).toEqual(0)

        // load again
        await openPage(browser, next, '/prerendered/fallback', { waitHydration: false })
        const t7again = await visibleElement(browser, '#t7 .span')
        // the span was prerendered during the build
        expect(parseInt((await t7again.textContent())!)).toEqual(0)
        const t8again = await visibleElement(browser, '#t8 .span')
        // the span was prerendered during the build
        expect(parseInt((await t8again.textContent())!)).toEqual(0)
      }
    })
    test('should allow creating Spans during prerendering at runtime - inside a Cache Components', async ({
      browser,
    }) => {
      await openPage(browser, next, '/novel/cache')
      const onMiss = await gate(next, 'vercel && adapter && onMiss')

      async function loadCachedPrerender(pathname: string) {
        // The first response and the background prerender can have independent
        // spans, including when they race to fill a use-cache entry. Compare
        // cached responses only after the background prerender is available.
        await expect(async () => {
          const response = await fetch(next.url + pathname)
          expect(response.status).toBe(200)
          await response.text()
          expect(response.headers.get('x-vercel-cache')).toBe('HIT')
        }).toPass({ timeout: 3_000 })
        await openPage(browser, next, pathname, { waitHydration: false })
      }

      {
        if (onMiss) {
          await loadCachedPrerender('/novel/cache')
        }
        const t7 = await visibleElement(browser, '#t7 .span')
        const t7value = parseInt((await t7.textContent())!)
        // the span was prerendered at runtime
        expect(t7value).not.toEqual(0)

        const t8 = await visibleElement(browser, '#t8 .span')
        const t8value = parseInt((await t8.textContent())!)
        // the span was prerendered at runtime
        expect(t8value).not.toEqual(0)

        // load again
        await openPage(browser, next, '/novel/cache', { waitHydration: false })
        const t7again = await visibleElement(browser, '#t7 .span')
        const t7againValue = parseInt((await t7again.textContent())!)
        // this page was cached so the span should be cached too
        expect(t7againValue).toEqual(t7value)

        const t8again = await visibleElement(browser, '#t8 .span')
        const t8againValue = parseInt((await t8again.textContent())!)
        // this page was cached so the span should be cached too
        expect(t8againValue).toEqual(t8value)
      }

      {
        await openPage(browser, next, '/novel/server', { waitHydration: false })
        if (onMiss) {
          await loadCachedPrerender('/novel/server')
        }
        const t7 = await visibleElement(browser, '#t7 .span')
        const t7value = parseInt((await t7.textContent())!)
        // the span was prerendered at runtime
        expect(t7value).not.toEqual(0)
        const t8 = await visibleElement(browser, '#t8 .span')
        const t8value = parseInt((await t8.textContent())!)
        // the span was prerendered at runtime
        expect(t8value).not.toEqual(0)

        // load again
        await openPage(browser, next, '/novel/server', { waitHydration: false })
        const t7again = await visibleElement(browser, '#t7 .span')
        const t7againValue = parseInt((await t7again.textContent())!)
        const t8again = await visibleElement(browser, '#t8 .span')
        const t8againValue = parseInt((await t8again.textContent())!)
        if (isNextDeploy) {
          // Both responses were loaded from the completed prerender.
          expect(t7againValue).toEqual(t7value)
          expect(t8againValue).toEqual(t8value)
        } else {
          // next start renders the first response independently of the
          // background prerender.
          expect(t7againValue).not.toEqual(t7value)
          expect(t8againValue).not.toEqual(t8value)
        }
      }
    })
    test('should allow creating Spans during resuming a fallback - inside a Cache Component', async ({
      browser,
    }) => {
      await openPage(browser, next, '/novel/fallback')
      {
        const t7 = await visibleElement(browser, '#t7 .span')
        const t7value = parseInt((await t7.textContent())!)
        // the span was prerendered at runtime
        expect(t7value).not.toEqual(0)
        const t8 = await visibleElement(browser, '#t8 .span')
        const t8value = parseInt((await t8.textContent())!)
        // the span was prerendered at runtime
        expect(t8value).not.toEqual(0)

        // load again
        await openPage(browser, next, '/novel/fallback', { waitHydration: false })
        const t7again = await visibleElement(browser, '#t7 .span')
        const t7againValue = parseInt((await t7again.textContent())!)
        // this page renders the spans in the resume on each request
        expect(t7againValue).not.toEqual(t7value)
        expect(t7againValue).not.toEqual(0)

        const t8again = await visibleElement(browser, '#t8 .span')
        const t8againValue = parseInt((await t8again.textContent())!)
        // this page renders the spans in the resume on each request
        expect(t8againValue).not.toEqual(t8value)
        expect(t8againValue).not.toEqual(0)
      }
    })
    test('should allow creating Spans from a tracer acquired before provider registration', async ({
      browser,
    }) => {
      const outputIndex = (await next.get<string>('cliOutput')).length
      await openPage(browser, next, '/novel/early-span')
      // Guard the reported regression directly: span ID generation must not be treated as dynamic Math.random() access during prerendering.
      expect(
        (await next.get<string>('cliOutput'))
          .slice(outputIndex)
          .match(/unstable value.*Math\.random\(\).*prerendering/)
      ).toBeNull()
      const result = await visibleElement(browser, '#t9 .result')
      expect(await result.textContent()).toEqual('42')
    })
  }
})
