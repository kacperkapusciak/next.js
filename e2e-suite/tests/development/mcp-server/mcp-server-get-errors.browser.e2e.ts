// Ported from test/development/mcp-server/mcp-server-get-errors.browser.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import stripAnsi from 'strip-ansi'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'
import { launchStandaloneSession, readMcpTool } from './mcp-server.util.ts'

test.describe('mcp-server get_errors tool', () => {
  const next = createNextApp({
    source: 'test/development/mcp-server/mcp-server-get-errors.browser.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      // The config-warning test controls both options explicitly.
      env: {
        __NEXT_CACHE_COMPONENTS: 'false',
        __NEXT_PARTIAL_PREFETCHING: 'false',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const readErrors = (id: string) => readMcpTool(next.url, id, 'get_errors')

  test('reports config errors before a browser connects and clears them after a fix', async ({
    browser,
  }) => {
    const originalConfig = await next.call<string>('readFile', 'next.config.js')
    await next.call('stop')
    try {
      await next.patchFile(
        'next.config.js',
        'module.exports = { experimental: { invalidTestProperty: true } }'
      )
      await next.call('start')

      const disconnected = await readErrors('test-config-error')
      expect(disconnected).toMatchObject({
        configErrors: [{ message: expect.stringContaining('invalidTestProperty') }],
        error: expect.stringContaining('No browser sessions connected'),
        sessionErrors: [],
      })

      await openPage(browser, next, '/')
      try {
        await expect(async () => {
          const connected = await readErrors('test-config-connected')
          expect(connected.error).toBeUndefined()
          expect(connected.configErrors).toEqual(disconnected.configErrors)
        }).toPass({ timeout: 3_000 })
      } finally {
        // The page must not reconnect when the server restarts.
        await browser.goto('about:blank')
      }
    } finally {
      await next.call('stop')
      await next.patchFile('next.config.js', originalConfig)
      await next.call('start')
    }

    const fixed = await readErrors('test-config-fixed')
    expect(fixed).toMatchObject({
      configErrors: [],
      error: expect.stringContaining('No browser sessions connected'),
      sessionErrors: [],
    })
  })

  test('reports compatibility warnings with and without a connected browser', async ({
    browser,
  }) => {
    const originalConfig = await next.call<string>('readFile', 'next.config.js')
    await next.call('stop')

    try {
      await next.patchFile(
        'next.config.js',
        'module.exports = { cacheComponents: true, experimental: { useCache: true } }'
      )
      await next.call('start')

      const disconnected = await readErrors('config-warnings')
      expect(disconnected.configErrors).toEqual(
        expect.arrayContaining([
          {
            name: 'Warning',
            message: expect.stringContaining(
              'Set `partialPrefetching` to either `true` or `false`.'
            ),
            stack: null,
          },
          {
            name: 'Warning',
            message: expect.stringContaining('`experimental.useCache` is no longer needed'),
            stack: null,
          },
        ])
      )

      await openPage(browser, next, '/')
      try {
        await expect(async () => {
          const connected = await readErrors('config-warnings-browser')
          expect(connected.error).toBeUndefined()
          expect(connected.configErrors).toEqual(disconnected.configErrors)
        }).toPass({ timeout: 3_000 })
      } finally {
        // The page must not reconnect when the server restarts.
        await browser.goto('about:blank')
      }
    } finally {
      await next.call('stop')
      await next.patchFile('next.config.js', originalConfig)
      await next.call('start')
    }

    const fixed = await readErrors('config-warnings-fixed')
    expect(fixed.configErrors).toEqual([])
  })

  test('should return no errors for clean page', async ({ browser }) => {
    await openPage(browser, next, '/')
    const errors = await readErrors('test-1')
    await expectInlineSnapshot(
      errors,
      `
      {
        "browserConnected": true,
        "buildErrors": [],
        "configErrors": [],
        "serverErrors": [],
        "sessionErrors": [],
      }
    `
    )
  })

  test('should capture runtime errors with source-mapped stack frames', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('a[href="/runtime-error"]').click()

    let errors: any
    await expect(async () => {
      const sessionId = 'test-2-' + Date.now()
      errors = await readErrors(sessionId)
      expect(errors.sessionErrors).toHaveLength(1)
      expect(errors.sessionErrors[0].runtimeErrors).toHaveLength(1)
    }).toPass({ timeout: 3_000 })

    expect(errors.sessionErrors[0]).toMatchObject({
      url: '/runtime-error',
      buildError: null,
      runtimeErrors: [
        {
          type: 'runtime',
          errorName: 'Error',
          message: 'Test runtime error',
          stack: expect.arrayContaining([
            expect.objectContaining({
              file: expect.stringContaining('app/runtime-error/page.tsx'),
              methodName: 'RuntimeErrorPage',
            }),
          ]),
        },
      ],
    })
  })

  test('should capture build errors when directly visiting error page', async ({ browser }) => {
    await openPage(browser, next, '/build-error')

    let errors: any
    await expect(async () => {
      const sessionId = 'test-4-' + Date.now()
      errors = await readErrors(sessionId)
      expect(errors.sessionErrors).toHaveLength(1)
      expect(errors.sessionErrors[0].buildError).toBeTruthy()
    }).toPass({ timeout: 3_000 })

    expect(errors.sessionErrors[0]).toMatchObject({
      url: '/build-error',
      buildError: expect.any(String),
    })

    // Check the build error contains the expected syntax error message
    expect(stripAnsi(errors.sessionErrors[0].buildError)).toContain(
      'Unexpected token. Did you mean'
    )
    expect(stripAnsi(errors.sessionErrors[0].buildError)).toContain('build-error/page.tsx')
  })

  test('should capture errors from multiple browser sessions', async () => {
    // Restart the server
    await next.call('stop')
    await next.call('start')

    // Open two independent browser sessions concurrently
    const [s1, s2] = await Promise.all([
      launchStandaloneSession(next.url, '/runtime-error'),
      launchStandaloneSession(next.url, '/runtime-error-2'),
    ])

    try {
      // Wait for server to be ready
      await setTimeout(1000)
      let errors: any
      await expect(async () => {
        const sessionId = 'test-multi-' + Date.now()
        errors = await readErrors(sessionId)
        // Check that we have at least the 2 sessions we created
        expect(errors.sessionErrors.length).toBeGreaterThanOrEqual(2)
        // Ensure both our sessions are present
        const urls = errors.sessionErrors.map((s: any) => s.url)
        expect(urls).toContain('/runtime-error')
        expect(urls).toContain('/runtime-error-2')
      }).toPass({ timeout: 3_000 })

      // Find each session's errors
      const session1 = errors.sessionErrors.find((s: any) => s.url === '/runtime-error')
      const session2 = errors.sessionErrors.find((s: any) => s.url === '/runtime-error-2')

      expect(session1).toMatchObject({
        url: '/runtime-error',
        runtimeErrors: [
          {
            type: 'runtime',
            message: 'Test runtime error',
            stack: expect.arrayContaining([
              expect.objectContaining({
                file: expect.stringContaining('app/runtime-error/page.tsx'),
                methodName: 'RuntimeErrorPage',
              }),
            ]),
          },
        ],
      })

      expect(session2).toMatchObject({
        url: '/runtime-error-2',
        runtimeErrors: [
          {
            type: 'runtime',
            message: 'Test runtime error 2',
            stack: expect.arrayContaining([
              expect.objectContaining({
                file: expect.stringContaining('app/runtime-error-2/page.tsx'),
                methodName: 'RuntimeErrorPage',
              }),
            ]),
          },
        ],
      })
    } finally {
      await s1.close()
      await s2.close()
    }
  })
})
