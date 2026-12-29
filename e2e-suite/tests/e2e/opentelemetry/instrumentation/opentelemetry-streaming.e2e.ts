// Ported from test/e2e/opentelemetry/instrumentation/opentelemetry-streaming.test.ts
// Sandbox: fresh
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import {
  connectCollector,
  type Collector,
} from '../../../../../test/e2e/opentelemetry/instrumentation/collector.ts'
import type { SavedSpan } from '../../../../../test/e2e/opentelemetry/instrumentation/constants.ts'
import { createTestDataServer } from '../../../../../test/lib/test-data-service/writer.ts'
import { createTestLog } from '../../../../../test/lib/test-log.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const { dependencies } = JSON.parse(
  readFileSync(
    new URL(
      '../../../../../test/e2e/opentelemetry/instrumentation/package.json',
      import.meta.url
    ),
    'utf8'
  )
)

test.describe('opentelemetry - default', () => {
  const pendingGates = new Map<string, () => void>()
  let gateArrivals = createTestLog()
  const { _server: gateServer } = createTestDataServer((id, response) => {
    pendingGates.set(id, () => response.resolve())
    gateArrivals.log(id)
  })

  // `setupOpenTelemetry()` of the source. The ports are only known once the
  // servers listen, and `next.start()` sends `env` after that.
  const env: Record<string, string> = {
    NEXT_OTEL_PERFORMANCE_PREFIX: 'client-component-loading-test',
    NEXT_TELEMETRY_DISABLED: '1',
  }
  const next = createNextApp({
    source: 'test/e2e/opentelemetry/instrumentation/opentelemetry-streaming.test.ts',
    setup: { skipDeployment: true, dependencies, env },
  })
  let collector: Collector | undefined

  function getCollector(): Collector {
    if (!collector) {
      throw new Error('OpenTelemetry collector is not connected')
    }
    return collector
  }

  test.beforeAll(async () => {
    // Bind before the collector and Next start so neither can take the gate's port.
    await once(gateServer.listen(0), 'listening')
    env.TEST_CLIENT_COMPONENT_GATE_PORT = String((gateServer.address() as AddressInfo).port)
    collector = await connectCollector()
    env.TEST_OTEL_COLLECTOR_PORT = String(collector.port)
    await next.start()
  })
  test.beforeEach(() => {
    collector?.reset()
  })
  test.afterAll(async () => {
    await next.stop()
    if (gateServer.listening) {
      await new Promise<void>((resolve, reject) =>
        gateServer.close((err) => (err ? reject(err) : resolve()))
      )
    }
    await collector?.shutdown()
  })

  test.describe('client component loading across streamed renders', () => {
    let traceNumber = 0

    function newTraceId() {
      return (++traceNumber).toString(16).padStart(32, '0')
    }

    function traceparent(traceId: string) {
      return `00-${traceId}-${'1'.repeat(16)}-01`
    }

    test.beforeEach(() => {
      gateArrivals = createTestLog()
    })
    test.afterEach(() => {
      for (const release of pendingGates.values()) release()
      pendingGates.clear()
    })

    function releaseGate(id: string) {
      const gate = pendingGates.get(id)
      expect(gate).toBeDefined()
      pendingGates.delete(id)
      gate!()
    }

    async function openGatedPage({
      id,
      traceId,
      extra = false,
    }: {
      id: string
      traceId: string
      extra?: boolean
    }) {
      // The gate timeout starts after response headers arrive so it excludes
      // dev compilation.
      const response = await fetch(
        `${next.url}/app/test/client-component-loading?id=${id}${extra ? '&variant=extra' : ''}`,
        { headers: { traceparent: traceparent(traceId) } }
      )
      expect(response.status).toBe(200)
      await gateArrivals.waitFor([id])
      return response
    }

    async function finishPage(response: Response, extra = false) {
      const html = await response.text()
      expect(html).toContain('<span id="early-client">')
      expect(html).toContain('<span id="late-client">')
      if (extra) expect(html).toContain('<span id="extra-late-client">')
    }

    function loadingSpans(traceId: string): SavedSpan[] {
      return getCollector()
        .getSpans()
        .filter(
          (span) =>
            span.traceId === traceId &&
            span.attributes?.['next.span_type'] === 'NextNodeServer.clientComponentLoading'
        )
    }

    async function flush() {
      const response = await fetch(`${next.url}/api/app/test/client-component-flush`, {
        method: 'POST',
      })
      expect(response.status).toBe(204)
    }

    async function expectNoLoadingSpanWhileBlocked(traceId: string) {
      // Flush in-flight exports before making a negative assertion.
      await flush()
      expect(loadingSpans(traceId)).toEqual([])
    }

    async function loadCount(traceId: string): Promise<number> {
      let count = 0
      await expect(async () => {
        const spans = loadingSpans(traceId)
        expect(spans).toHaveLength(1)
        const requestSpans = getCollector()
          .getSpans()
          .filter(
            (span) =>
              span.traceId === traceId &&
              span.attributes?.['next.span_type'] === 'BaseServer.handleRequest'
          )
        expect(requestSpans).toHaveLength(1)
        expect(spans[0].parentId).toBe(requestSpans[0].id)
        count = spans[0].attributes?.['next.clientComponentLoadCount'] as number
        expect(count).toBeGreaterThan(0)
      }).toPass({ timeout: 3000 })
      return count
    }

    async function expectServerActionCompleted(traceId: string | undefined) {
      await expect
        .poll(
          () =>
            getCollector()
              .getSpans()
              .filter(
                (span) =>
                  span.traceId === traceId && span.name === 'test.serverActionCompleted'
              ),
          { timeout: 3000 }
        )
        .toHaveLength(1)
    }

    async function renderBaseline(extra: boolean): Promise<number> {
      const traceId = newTraceId()
      const id = `baseline-${traceId}`
      const response = await openGatedPage({ id, traceId, extra })
      releaseGate(id)
      await finishPage(response, extra)
      return loadCount(traceId)
    }

    test.each(['a', 'b'] as const)(
      'keeps overlapping render metrics when %s finishes first',
      async (finishFirst) => {
        // Warm both module sets before measuring the sequential baselines.
        await renderBaseline(false)
        await renderBaseline(true)
        const normalCount = await renderBaseline(false)
        const extraCount = await renderBaseline(true)
        expect(extraCount).toBeGreaterThan(normalCount)

        const traceA = newTraceId()
        const traceB = newTraceId()
        const responseA = await openGatedPage({ id: 'a', traceId: traceA })
        const responseB = await openGatedPage({
          id: 'b',
          traceId: traceB,
          extra: true,
        })
        await expectNoLoadingSpanWhileBlocked(traceA)
        await expectNoLoadingSpanWhileBlocked(traceB)

        const requests = {
          a: {
            id: 'a',
            response: responseA,
            traceId: traceA,
            count: normalCount,
            extra: false,
          },
          b: {
            id: 'b',
            response: responseB,
            traceId: traceB,
            count: extraCount,
            extra: true,
          },
        }
        const first = requests[finishFirst]
        const second = requests[finishFirst === 'a' ? 'b' : 'a']

        releaseGate(first.id)
        await finishPage(first.response, first.extra)
        expect(await loadCount(first.traceId)).toBe(first.count)

        expect(pendingGates.has(second.id)).toBe(true)
        await expectNoLoadingSpanWhileBlocked(second.traceId)
        releaseGate(second.id)
        await finishPage(second.response, second.extra)
        expect(await loadCount(second.traceId)).toBe(second.count)
      }
    )

    const actionPath = '/app/test/client-component-action'

    async function getActionPage(traceId: string) {
      const response = await fetch(next.url + actionPath, {
        headers: { traceparent: traceparent(traceId) },
      })
      const $ = cheerio.load(await response.text())
      expect($('#action-result').text()).toBe('none')
      return { $, count: await loadCount(traceId) }
    }

    test('reports HTML loading after a form POST and leaves the next GET unchanged', async () => {
      await getActionPage(newTraceId())
      const { $, count: baseline } = await getActionPage(newTraceId())
      const form = $('form').first()
      expect(form.length).toBe(1)
      const formData = new FormData()
      form.find('input[type="hidden"]').each((_, input) => {
        const name = $(input).attr('name')
        if (name) formData.append(name, $(input).attr('value') ?? '')
      })
      formData.set('marker', 'action-completed')

      const actionTrace = newTraceId()
      const response = await fetch(next.url + actionPath, {
        method: 'POST',
        headers: {
          traceparent: traceparent(actionTrace),
          origin: new URL(next.url).origin,
        },
        body: formData,
      })
      expect(response.status).toBe(200)
      expect(await response.text()).toContain('<p id="action-result">action-completed</p>')
      await expectServerActionCompleted(actionTrace)
      await loadCount(actionTrace)

      const { count: nextGetCount } = await getActionPage(newTraceId())
      expect(nextGetCount).toBe(baseline)
    })

    test('does not report HTML loading metrics for an enhanced Server Action', async ({
      browser,
    }) => {
      await openPage(browser, next, actionPath)
      await expect(browser.locator('#action-result')).toHaveText('none')

      // Flush the initial document's metrics before measuring the action.
      await flush()
      getCollector().reset()

      await browser.locator('button[type="submit"]').first().click()
      await expect(browser.locator('#action-result')).toHaveText('action-completed', {
        timeout: 3000,
      })
      await flush()
      let requests: SavedSpan[] = []
      await expect
        .poll(
          () => {
            requests = getCollector()
              .getSpans()
              .filter(
                (span) =>
                  span.attributes?.['http.method'] === 'POST' &&
                  span.attributes?.['http.target'] === actionPath &&
                  span.attributes?.['next.span_type'] === 'BaseServer.handleRequest'
              )
            return requests
          },
          { timeout: 3000 }
        )
        .toHaveLength(1)
      const [actionRequest] = requests
      await expectServerActionCompleted(actionRequest.traceId)
      expect(loadingSpans(actionRequest.traceId!)).toEqual([])
    })

    test('reports HTML loading before unused delayed Flight content finishes', async () => {
      const traceId = newTraceId()
      const id = `html-boundary-${traceId}`
      const responsePromise = fetch(
        `${next.url}/app/test/client-component-html-boundary?id=${id}`,
        { headers: { traceparent: traceparent(traceId) } }
      )
      await gateArrivals.waitFor([id])
      const response = await responsePromise
      expect(response.status).toBe(200)

      await flush()

      let html: string
      let earlySpan: SavedSpan | undefined
      try {
        // The closed panel lets HTML finish even though its unused Flight
        // child remains behind the gate.
        await expect(async () => {
          const renderSpans = getCollector()
            .getSpans()
            .filter(
              (span) =>
                span.traceId === traceId &&
                span.attributes?.['next.span_type'] === 'AppRender.getBodyResult'
            )
          expect(renderSpans).toHaveLength(1)
          const spans = loadingSpans(traceId)
          expect(spans).toHaveLength(1)
          earlySpan = spans[0]
        }).toPass({ timeout: 3000 })
        expect(pendingGates.has(id)).toBe(true)
      } finally {
        releaseGate(id)
        html = await response.text()
      }

      expect(html).toContain('id="closed-panel"')
      expect(html).toContain('closed')
      expect(html).not.toContain('id="unused-client"')
      expect(earlySpan).toBeDefined()
      await flush()
      expect(loadingSpans(traceId)).toEqual([earlySpan])
    })

    test('includes async client module evaluation in HTML loading duration', async () => {
      const measurePath = '/api/app/test/client-component-measure'
      const reset = await fetch(next.url + measurePath, { method: 'DELETE' })
      expect(reset.status).toBe(204)

      const response = await fetch(next.url + '/app/test/slow-async-client', {
        headers: { traceparent: traceparent(newTraceId()) },
      })
      expect(response.status).toBe(200)
      expect(await response.text()).toContain(
        '<span id="slow-async-client">async client component</span>'
      )

      const measurements = await fetch(next.url + measurePath)
      expect(measurements.status).toBe(200)
      const durations = (await measurements.json()) as number[]
      expect(durations).toHaveLength(1)
      expect(durations[0]).toBeGreaterThan(1_000)
    })
  })
})
