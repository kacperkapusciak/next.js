// Ported from test/development/app-dir/request-insights-opentelemetry/request-insights-opentelemetry.test.ts
// Sandbox: fresh
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { RequestInsightsSnapshot } from 'next/dist/shared/lib/request-insights.js'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

/** `browser.elementByCss()`: the first match, once it is visible. */
async function elementByCss(browser: Browser, selector: string) {
  const element = browser.locator(selector).first()
  await element.waitFor({ timeout: 5_000 })
  return element
}

const click = async (browser: Browser, selector: string) =>
  (await elementByCss(browser, selector)).click()

async function openRequestInsightsPanel(browser: Browser) {
  // `toggleDevToolsIndicatorPopover()`
  const devToolsIndicator = browser.locator('nextjs-portal [data-nextjs-dev-tools-button]:visible')
  await devToolsIndicator.waitFor({ timeout: 5_000 })
  await devToolsIndicator.click()
  await click(browser, '[data-request-insights]')
  await browser.locator('.request-insights-list-toolbar').first().waitFor({ timeout: 10_000 })
  // The panel selector menu stays mounted for its exit animation and its
  // click-outside handler would close the freshly opened panel. Wait for
  // it to fully unmount before interacting with the panel.
  await expect
    .poll(
      () =>
        browser.evaluate(() => {
          const root = document.querySelector('nextjs-portal')?.shadowRoot
          return !root?.querySelector('#nextjs-dev-tools-menu')
        }),
      { timeout: 3_000 }
    )
    .toBe(true)
}

// 1.x reports the parent as `parentSpanId`, 2.x as `parentSpanContext`.
const sdks = [
  ['1.x', '1.30.1'],
  ['2.x', '2.12.0'],
] as const

for (const [version, sdk] of sdks) {
  test.describe(`request insights with OpenTelemetry SDK ${version}`, () => {
    const next = createNextApp({
      source:
        'test/development/app-dir/request-insights-opentelemetry/request-insights-opentelemetry.test.ts',
      setup: {
        dependencies: {
          '@opentelemetry/api': '1.9.0',
          '@opentelemetry/sdk-trace-node': sdk,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    async function getOtelSpanRequest() {
      const { requests } = (await (
        await fetch(next.url + '/_next/development/request-insights')
      ).json()) as RequestInsightsSnapshot
      const request = requests.find(
        (candidate) => candidate.route === '/api/otel-span' && candidate.kind !== 'instant-insights'
      )
      expect(request).toBeDefined()
      return request!
    }

    test.beforeAll(async () => {
      const response = await fetch(next.url + '/api/otel-span')
      if (!response.ok) {
        throw new Error(`/api/otel-span responded ${response.status}`)
      }
    })

    test('records application spans from the SDK', async () => {
      await expect(async () => {
        const request = await getOtelSpanRequest()
        const redis = request.spans.find((span) => span.name === 'redis GET')
        const replica = request.spans.find((span) => span.name === 'replica lookup')

        expect(redis).toMatchObject({
          category: 'opentelemetry',
          attributes: {
            'db.operation.name': 'GET',
            'db.pool.idle': 3,
            'db.query.summary': 'GET account:123',
          },
          events: [
            {
              name: 'redis event',
              attributes: { 'db.event.detail': 'cache miss' },
            },
          ],
          links: [
            {
              traceId: replica?.traceId,
              spanId: replica?.spanId,
              attributes: { 'db.link.role': 'replica' },
            },
          ],
        })
        expect(redis?.durationMs).toBeCloseTo(5)
        expect(replica?.attributes).toEqual({
          'url.full': 'https://replica.example.com/lookup?query=redacted',
          'url.query': 'redacted',
        })

        // The SDK parents the span under the active Next.js span, which Request
        // Insights records under the same span ID.
        const parent = request.spans.find((span) => span.spanId === redis?.parentSpanId)
        expect(parent?.attributes?.['next.span_type']).toEqual(expect.any(String))

        // Next.js spans must not be recorded a second time by the SDK processor.
        const otelSpanNames = request.spans
          .filter((span) => span.category === 'opentelemetry')
          .map((span) => span.name)
          .sort()
        expect(otelSpanNames).toEqual(['redis GET', 'replica lookup'])
      }).toPass({ timeout: 3_000 })
    })

    test('shows SDK spans in the Request Insights panel', async ({ browser }) => {
      await openPage(browser, next, '/')
      await openRequestInsightsPanel(browser)
      await click(browser, '.request-insights-filter-trigger')
      await click(
        browser,
        '.request-insights-filter-item[data-filter-value="activity:opentelemetry"]'
      )

      await expect(async () => {
        const state = await browser.evaluate(() => {
          const root = document.querySelector('nextjs-portal')?.shadowRoot
          const rows = Array.from(
            root?.querySelectorAll<HTMLButtonElement>('.request-insights-row') ?? []
          )
          const row = rows.find((candidate) => candidate.textContent?.includes('/api/otel-span'))
          row?.click()
          return { rowCount: rows.length, selected: row !== undefined }
        })
        expect(state).toEqual({ rowCount: 1, selected: true })
      }).toPass({ timeout: 3_000 })

      await expect(async () => {
        const colors = await browser.evaluate(() => {
          const root = document.querySelector('nextjs-portal')?.shadowRoot
          const color = (category: string) => {
            const marker = root?.querySelector<HTMLElement>(
              `.request-insights-span-marker[data-category="${category}"]`
            )
            return marker ? getComputedStyle(marker).backgroundColor : null
          }
          return {
            nextjs: color('nextjs'),
            opentelemetry: color('opentelemetry'),
          }
        })
        expect(colors.nextjs).not.toBeNull()
        expect(colors.opentelemetry).not.toBeNull()
        expect(colors.opentelemetry).not.toBe(colors.nextjs)
      }).toPass({ timeout: 3_000 })

      await expect(async () => {
        const state = await browser.evaluate(() => {
          const root = document.querySelector('nextjs-portal')?.shadowRoot
          const row = Array.from(
            root?.querySelectorAll<HTMLElement>(
              '.request-insights-span-row[data-category="opentelemetry"]'
            ) ?? []
          ).find((candidate) => candidate.textContent?.includes('redis GET'))
          row?.click()
          return {
            label:
              row?.querySelector('.request-insights-span-attribute-label')?.textContent ?? null,
          }
        })
        expect(state.label).toBe('GET account:123')
      }).toPass({ timeout: 3_000 })
    })
  })
}

for (const [version, sdk] of sdks) {
  test.describe(`request insights validation with OpenTelemetry SDK ${version}`, () => {
    const next = createNextApp({
      source:
        'test/development/app-dir/request-insights-opentelemetry/request-insights-opentelemetry.test.ts',
      setup: {
        env: { TEST_VALIDATE_ROOT: '1' },
        dependencies: {
          '@opentelemetry/api': '1.9.0',
          '@opentelemetry/sdk-trace-node': sdk,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('exports the validation root with Request Insights enabled', async () => {
      const response = await fetch(next.url + '/')
      expect(response.status).toBe(200)
      expect(await response.text()).toContain('hello world')

      await expect(async () => {
        const { requests } = (await (
          await fetch(next.url + '/_next/development/request-insights')
        ).json()) as RequestInsightsSnapshot
        const validation = requests.find(
          (request) => request.route === '/' && request.kind === 'instant-insights'
        )
        const root = validation?.spans.find(
          (span) => span.name === 'Instant Insights' && !span.parentSpanId
        )
        expect(root).toBeDefined()
        expect(await next.get('cliOutput')).toContain(
          'test: exported validation span ' +
            JSON.stringify({
              name: 'validate route (app) /',
              route: '/',
              traceId: root?.traceId,
              spanId: root?.spanId,
              parentSpanId: null,
            })
        )
      }).toPass({ timeout: 3_000 })
    })
  })
}
