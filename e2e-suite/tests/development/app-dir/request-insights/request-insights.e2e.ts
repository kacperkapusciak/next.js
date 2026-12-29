// Ported from test/development/app-dir/request-insights/request-insights.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import type { RequestInsight } from '../../../../../test/development/app-dir/request-insights/request-insights.types.ts'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { overlay } from '../../../../support/overlay.ts'

interface CommandResult {
  code: number | null
  cliOutput: string
}

test.describe('request insights', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/request-insights/request-insights.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const readSnapshot = async () =>
    (await (await fetch(next.url + '/_next/development/request-insights')).json()) as {
      requests: RequestInsight[]
    }
  const readRequestIds = async () =>
    new Set((await readSnapshot()).requests.map((request) => request.requestId))

  test('discovers the running dev server from the project lockfile', async () => {
    // A stale default lock from an earlier run must not shadow `build/dev/lock`.
    await next.patchFile(
      '.next/dev/lock',
      JSON.stringify({
        pid: process.pid,
        port: 1,
        hostname: 'localhost',
        appUrl: 'http://localhost:1',
        startedAt: 0,
      })
    )
    const result = await next.call<CommandResult>('runCommand', [
      'experimental-request-insights',
      'list',
    ])

    if (result.code !== 0) {
      throw new Error(result.cliOutput)
    }
    expect(result.cliOutput).toMatch(
      /No request insights captured yet|retained requests \(newest first\)/
    )

    const json = await next.call<CommandResult>('runCommand', [
      'experimental-request-insights',
      'list',
      '--json',
    ])
    expect(json.code).toBe(0)
    expect(JSON.parse(json.cliOutput)).toHaveProperty('requests')
  })

  test('keeps outer server and app render spans on the same request', async () => {
    await (await fetch(next.url + '/')).text()

    await expect(async () => {
      const snapshot = await readSnapshot()
      const pageRequests = snapshot.requests.filter((request) => request.route === '/')
      const requestsWithRelevantSpans = pageRequests.filter((request) =>
        request.spans.some((span) => {
          const spanType = span.attributes?.['next.span_type']
          return spanType === 'BaseServer.handleRequest' || spanType === 'AppRender.getBodyResult'
        })
      )

      expect(requestsWithRelevantSpans).toHaveLength(1)
      expect(
        requestsWithRelevantSpans[0].spans.map((span) => span.attributes?.['next.span_type'])
      ).toEqual(expect.arrayContaining(['BaseServer.handleRequest', 'AppRender.getBodyResult']))
    }).toPass({ timeout: 3_000 })
  })

  test.each([
    ['/catalog/available', 200, 'Rewritten legacy page', '/legacy/[slug]'],
    ['/catalog/missing', 404, 'Request Insights fallback page', '/legacy/[slug]'],
    ['/unmatched-insight', 404, 'Request Insights fallback page', '/_not-found'],
    ['/route-retry/accepted', 200, 'Specific App Router match', '/route-retry/[slug]'],
    ['/route-retry/declined', 200, 'Retried Pages Router match', '/route-retry/[...rest]'],
  ])('records the request route for %s', async (url, status, marker, route) => {
    const response = await fetch(next.url + url)
    expect(response.status).toBe(status)
    expect(await response.text()).toContain(marker)

    await expect(async () => {
      const snapshot = await readSnapshot()
      const requests = snapshot.requests.filter(
        (request) => request.kind === 'request' && request.url === url
      )
      expect(requests).toHaveLength(1)
      expect(requests[0]).toMatchObject({
        route,
        completedAt: expect.any(Number),
      })
      if (status === 404) {
        expect(requests[0].spans).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              attributes: expect.objectContaining({
                'next.route': '/_not-found',
              }),
            }),
          ])
        )
      }
    }).toPass({ timeout: 3_000 })
  })

  test('keeps the rendered route when the proxy records spans', async () => {
    const existingRequestIds = await readRequestIds()

    expect((await fetch(next.url + '/api/proxied-route?proxy-fetch=1')).status).toBe(200)
    expect((await fetch(next.url + '/proxied?proxy-fetch=1')).status).toBe(200)

    await expect(async () => {
      const snapshot = await readSnapshot()
      for (const [pathname, route] of [
        ['/api/proxied-route', '/api/proxied-route'],
        ['/proxied', '/proxied'],
      ]) {
        const request = snapshot.requests.find(
          (candidate) =>
            !existingRequestIds.has(candidate.requestId) &&
            candidate.kind !== 'instant-insights' &&
            candidate.url?.split('?')[0] === pathname
        )
        expect(request?.route).toBe(route)
        expect(
          request?.spans.find(
            (span) =>
              span.attributes?.['next.span_type'] === 'BaseServer.handleRequest' &&
              span.name !== 'GET'
          )?.name
        ).toBe(`GET ${route}`)
      }
    }).toPass({ timeout: 3_000 })
  })

  test('records route module loading and preparation spans', async () => {
    const existingRequestIds = await readRequestIds()

    const response = await fetch(next.url + '/api/source?route-module-spans=1')
    expect(response.status).toBe(200)
    await response.json()

    await expect(async () => {
      const snapshot = await readSnapshot()
      const matchingRequests = snapshot.requests.filter(
        (request) =>
          !existingRequestIds.has(request.requestId) &&
          request.url === '/api/source?query=redacted' &&
          request.kind !== 'instant-insights'
      )

      expect(matchingRequests).toHaveLength(1)
      const request = matchingRequests[0]
      const loadSpans = request.spans.filter(
        (span) => span.attributes?.['next.span_type'] === 'LoadComponents.loadRouteModule'
      )
      const loadComponentsSpans = request.spans.filter(
        (span) => span.attributes?.['next.span_type'] === 'LoadComponents.loadComponents'
      )
      const prepareSpans = request.spans.filter(
        (span) => span.attributes?.['next.span_type'] === 'RouteModule.prepare'
      )
      const renderResponseComponentsSpans = request.spans.filter(
        (span) =>
          span.attributes?.['next.span_type'] === 'BaseServer.renderToResponseWithComponents'
      )
      const userlandSpans = request.spans.filter(
        (span) => span.attributes?.['next.span_type'] === 'AppRouteRouteModule.loadUserland'
      )
      const manifestSpans = request.spans.filter(
        (span) => span.attributes?.['next.span_type'] === 'RouteModule.loadManifests'
      )

      expect(loadComponentsSpans).toHaveLength(1)
      expect(prepareSpans).toHaveLength(1)
      expect(renderResponseComponentsSpans).toHaveLength(1)
      const rootSpans = request.spans.filter(
        (span) =>
          span.attributes?.['next.span_type'] === 'BaseServer.handleRequest' &&
          span.traceId === prepareSpans[0].traceId
      )
      expect(rootSpans).toHaveLength(1)
      const rootSpan = rootSpans[0]
      expect(loadSpans).toEqual([
        expect.objectContaining({
          name: 'load route module',
          parentSpanId: loadComponentsSpans[0].spanId,
          durationMs: expect.any(Number),
          status: 'ok',
          traceId: rootSpan.traceId,
          attributes: {
            'next.span_category': 'nextjs',
            'next.span_name': 'load route module',
            'next.span_type': 'LoadComponents.loadRouteModule',
          },
        }),
      ])
      expect(prepareSpans).toEqual([
        expect.objectContaining({
          name: 'prepare route module',
          parentSpanId: renderResponseComponentsSpans[0].spanId,
          durationMs: expect.any(Number),
          status: 'ok',
          traceId: rootSpan.traceId,
          attributes: {
            'next.span_category': 'nextjs',
            'next.span_name': 'prepare route module',
            'next.span_type': 'RouteModule.prepare',
          },
        }),
      ])
      expect(userlandSpans).toEqual([
        expect.objectContaining({
          name: 'load app route module',
          parentSpanId: renderResponseComponentsSpans[0].spanId,
          durationMs: expect.any(Number),
          status: 'ok',
          traceId: rootSpan.traceId,
          attributes: {
            'next.route': '/api/source',
            'next.span_category': 'nextjs',
            'next.span_name': 'load app route module',
            'next.span_type': 'AppRouteRouteModule.loadUserland',
          },
        }),
      ])
      expect(manifestSpans).toEqual([
        expect.objectContaining({
          name: 'load route manifests',
          parentSpanId: prepareSpans[0].spanId,
          durationMs: expect.any(Number),
          status: 'ok',
          traceId: rootSpan.traceId,
          attributes: {
            'next.span_category': 'nextjs',
            'next.span_name': 'load route manifests',
            'next.span_type': 'RouteModule.loadManifests',
          },
        }),
      ])

      for (const span of [...loadSpans, ...prepareSpans, ...userlandSpans, ...manifestSpans]) {
        expect(Number.isFinite(span.durationMs)).toBe(true)
        expect(span.durationMs).toBeGreaterThanOrEqual(0)
      }
    }).toPass({ timeout: 3_000 })
  })

  test('classifies static files as assets in the serialized snapshot', async () => {
    const response = await fetch(next.url + '/request-insights-asset.svg')
    expect(response.status).toBe(200)
    await response.text()

    await expect(async () => {
      const snapshot = await readSnapshot()
      const request = snapshot.requests.find(
        (candidate) =>
          candidate.url === '/request-insights-asset.svg' && candidate.kind !== 'instant-insights'
      )

      expect(request).toEqual(expect.objectContaining({ source: 'asset' }))
    }).toPass({ timeout: 3_000 })
  })

  test('does not classify an asset URL rewritten by proxy as an asset', async () => {
    const existingRequestIds = await readRequestIds()

    const response = await fetch(next.url + '/request-insights-asset.svg?rewrite-to-page=1')
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('behind proxy')

    await expect(async () => {
      const snapshot = await readSnapshot()
      const request = snapshot.requests.find(
        (candidate) =>
          candidate.route === '/behind-proxy' &&
          !existingRequestIds.has(candidate.requestId) &&
          candidate.kind !== 'instant-insights'
      )

      expect(request).toEqual(expect.objectContaining({ source: 'page' }))
    }).toPass({ timeout: 3_000 })
  })

  test('does not attribute Request Insights bookkeeping to the app', async ({ browser }) => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    await openPage(browser, next, '/safe-clock')

    const text = browser.locator('p').first()
    await text.waitFor({ timeout: 5_000 })
    await expect(text).toHaveText('safe clock', { timeout: 3_000 })
    await overlay(browser).waitForNoRedbox()
    expect((await next.get<string>('cliOutput')).slice(outputIndex)).not.toContain(
      'Route "/safe-clock": Next.js encountered the unstable value `Date.now()` while prerendering.'
    )
  })

  test('still reports genuine app wall-clock access with app source attribution', async ({
    browser,
  }) => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    await openPage(browser, next, '/app-date-now')

    await expect(async () => {
      const output = (await next.get<string>('cliOutput')).slice(outputIndex)
      expect(output).toContain(
        'Route "/app-date-now": Next.js encountered the unstable value `Date.now()` while prerendering.'
      )
      expect(output).toMatch(/at Page \(app\/app-date-now\/page\.tsx:\d+:\d+\)/)
    }).toPass({ timeout: 3_000 })
  })

  test('records Instant Insights separately from its originating request', async () => {
    await (await fetch(next.url + '/instant-insights')).text()

    await expect(async () => {
      const snapshot = await readSnapshot()
      const routeInsights = snapshot.requests.filter(
        (request) => request.route === '/instant-insights'
      )
      const instantInsights = routeInsights.find((request) => request.kind === 'instant-insights')
      const request = routeInsights.find(
        (item) => item.kind === 'request' && item.requestId === instantInsights?.parentRequestId
      )

      expect(instantInsights).toEqual(
        expect.objectContaining({
          kind: 'instant-insights',
          durationMs: expect.any(Number),
          status: 'ok',
        })
      )
      expect(instantInsights?.htmlRequestId).toBe(request?.htmlRequestId)
      expect(instantInsights?.parentRequestId).toBe(request?.requestId)
      const rootSpans = instantInsights?.spans.filter(
        (span) =>
          span.attributes?.['next.span_type'] === 'AppRender.instantInsights' &&
          span.name === 'Instant Insights'
      )
      expect(rootSpans?.length).toBeGreaterThan(0)
      for (const rootSpan of rootSpans ?? []) {
        expect(rootSpan.parentSpanId).toBeUndefined()
      }

      const pipelineSpanTypes = [
        'AppRender.instantInsights.prepareValidation',
        'AppRender.instantInsights.runValidation',
      ]
      const pipelineSpans = instantInsights?.spans.filter((span) =>
        pipelineSpanTypes.includes(span.attributes?.['next.span_type'] as string)
      )
      expect(pipelineSpans?.map((span) => span.attributes?.['next.span_type'])).toEqual(
        expect.arrayContaining([
          'AppRender.instantInsights.prepareValidation',
          'AppRender.instantInsights.runValidation',
        ])
      )
      for (const span of pipelineSpans ?? []) {
        expect(rootSpans?.some((rootSpan) => rootSpan.spanId === span.parentSpanId)).toBe(true)
      }

      const runValidationSpan = pipelineSpans?.find(
        (span) => span.attributes?.['next.span_type'] === 'AppRender.instantInsights.runValidation'
      )
      const workerLoadSpan = instantInsights?.spans.find(
        (span) => span.attributes?.['next.span_type'] === 'LoadComponents.loadRouteModule'
      )
      for (const spanType of [
        'AppRender.instantInsights.warmup',
        'AppRender.instantInsights.staticShell',
      ]) {
        const phase = instantInsights?.spans.find(
          (span) => span.attributes?.['next.span_type'] === spanType
        )
        expect(phase).toEqual(
          expect.objectContaining({
            parentSpanId: runValidationSpan?.spanId,
            traceId: runValidationSpan?.traceId,
            status: 'ok',
            durationMs: expect.any(Number),
          })
        )
      }
      if (isTurbopack) {
        const spansById = new Map(
          instantInsights?.spans.flatMap((span) =>
            span.spanId ? [[span.spanId, span] as const] : []
          )
        )
        const expectDescendantOfRunValidation = (
          span: RequestInsight['spans'][number] | undefined
        ) => {
          const visited = new Set<string>()
          let ancestor = span
          while (ancestor?.parentSpanId && ancestor.parentSpanId !== runValidationSpan?.spanId) {
            expect(visited.has(ancestor.parentSpanId)).toBe(false)
            visited.add(ancestor.parentSpanId)
            ancestor = spansById.get(ancestor.parentSpanId)
          }
          expect(ancestor?.parentSpanId).toBe(runValidationSpan?.spanId)
        }

        expect(workerLoadSpan).toEqual(
          expect.objectContaining({
            name: 'load route module',
            traceId: runValidationSpan?.traceId,
            status: 'ok',
          })
        )
        expectDescendantOfRunValidation(workerLoadSpan)
      } else {
        // The dev validation worker only runs with Turbopack. Do not invent a
        // worker span for the in-process Webpack validation path.
        expect(workerLoadSpan).toBeUndefined()
      }

      expect(
        request?.spans.some(
          (span) =>
            span.attributes?.['next.span_type'] === 'AppRender.instantInsights' ||
            pipelineSpanTypes.includes(span.attributes?.['next.span_type'] as string)
        )
      ).toBe(false)
    }).toPass({ timeout: 3_000 })
  })

  test('classifies an App Route before its handler completes', async () => {
    const existingRequestIds = await readRequestIds()
    const waitKey = `active-${Date.now()}`
    const requestPath = `/api/app-stream-lifecycle?wait=${waitKey}`
    const recordedRequestPath = '/api/app-stream-lifecycle?query=redacted'
    const responsePromise = fetch(next.url + requestPath)

    try {
      await expect(async () => {
        const snapshot = await readSnapshot()
        const matchingRequests = snapshot.requests.filter(
          (request) =>
            !existingRequestIds.has(request.requestId) &&
            request.url === recordedRequestPath &&
            request.kind !== 'instant-insights'
        )

        expect(matchingRequests).toHaveLength(1)
        expect(matchingRequests[0]).toEqual(
          expect.objectContaining({
            source: 'app-route',
            proxyStatus: 'matched',
          })
        )
        expect(matchingRequests[0].completedAt).toBeUndefined()
      }).toPass({ timeout: 30_000 })
    } finally {
      await expect(async () => {
        const release = await fetch(next.url + `/api/app-stream-lifecycle?release=${waitKey}`, {
          method: 'POST',
        })
        expect(release.status).toBe(204)
      }).toPass({ timeout: 30_000 })
    }

    const response = await responsePromise
    expect(response.status).toBe(202)
    expect(await response.text()).toContain('finished')

    await expect(async () => {
      const snapshot = await readSnapshot()
      const matchingRequests = snapshot.requests.filter(
        (request) =>
          !existingRequestIds.has(request.requestId) &&
          request.url === recordedRequestPath &&
          request.kind !== 'instant-insights' &&
          request.spans.some((span) => span.attributes?.['http.method'] === 'GET')
      )

      expect(matchingRequests).toHaveLength(1)
      expect(matchingRequests[0].completedAt).toEqual(expect.any(Number))
      expect(matchingRequests[0].spans.map((span) => span.attributes?.['next.span_type'])).toEqual(
        expect.arrayContaining([
          'Middleware.execute',
          'BaseServer.handleRequest',
          'AppRouteRouteHandlers.runHandler',
        ])
      )
    }).toPass({ timeout: 3_000 })
  })

  test('classifies a Page after proxy completes', async () => {
    const existingRequestIds = await readRequestIds()
    const requestPath = `/api/proxied-page?run=${Date.now()}`
    const recordedRequestPath = '/api/proxied-page?query=redacted'
    const response = await fetch(next.url + requestPath)
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('proxied page')

    await expect(async () => {
      const snapshot = await readSnapshot()
      const matchingRequests = snapshot.requests.filter(
        (request) =>
          !existingRequestIds.has(request.requestId) &&
          request.url === recordedRequestPath &&
          request.kind !== 'instant-insights'
      )

      expect(matchingRequests).toHaveLength(1)
      expect(matchingRequests[0]).toEqual(
        expect.objectContaining({
          source: 'page',
          proxyStatus: 'matched',
        })
      )
      expect(matchingRequests[0].spans.map((span) => span.attributes?.['next.span_type'])).toEqual(
        expect.arrayContaining([
          'Middleware.execute',
          'BaseServer.handleRequest',
          'AppRender.getBodyResult',
        ])
      )
    }).toPass({ timeout: 3_000 })
  })
})
