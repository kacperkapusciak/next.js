// Ported from test/development/mcp-server/mcp-server-get-page-metadata.test.ts
import { setTimeout } from 'node:timers/promises'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { launchStandaloneSession, readMcpTool } from './mcp-server.util.ts'

const readPageMetadata = (url: string, id: string) => readMcpTool(url, id, 'get_page_metadata')

test.describe('mcp-server get_page_metadata tool', () => {
  test.describe('app router', () => {
    const next = createNextApp({
      source: 'test/development/mcp-server/mcp-server-get-page-metadata.test.ts',
      setup: { files: fileRef('fixtures/parallel-routes-template') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should return metadata for basic page', async ({ browser }) => {
      await openPage(browser, next, '/')
      const metadata = await readPageMetadata(next.url, 'test-basic')

      expect(metadata.sessions).toHaveLength(1)
      expect(metadata.sessions[0]).toMatchObject({
        url: '/',
        routerType: 'app',
      })
      expect(metadata.sessions[0].segments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'app/layout.tsx' }),
          expect.objectContaining({
            path: 'global-error.js',
            isBoundary: true,
            isBuiltin: true,
          }),
          expect.objectContaining({ path: 'app/error.tsx', isBoundary: true }),
          expect.objectContaining({
            path: 'app/loading.tsx',
            isBoundary: true,
          }),
          expect.objectContaining({
            path: 'app/not-found.tsx',
            isBoundary: true,
          }),
          expect.objectContaining({ path: 'app/page.tsx' }),
        ])
      )
    })

    test('should return metadata for parallel routes', async ({ browser }) => {
      await openPage(browser, next, '/parallel')

      let metadata: any
      await expect(async () => {
        const sessionId = 'test-parallel-' + Date.now()
        metadata = await readPageMetadata(next.url, sessionId)
        expect(metadata.sessions).toHaveLength(1)
        // Ensure we have the parallel route files
        const paths = metadata.sessions[0].segments.map((s: any) => s.path)
        expect(paths).toContain('app/parallel/@sidebar/page.tsx')
        expect(paths).toContain('app/parallel/@content/page.tsx')
        expect(paths).toContain('app/parallel/page.tsx')
      }).toPass({ timeout: 3_000 })

      expect(metadata.sessions[0]).toMatchObject({
        url: '/parallel',
        routerType: 'app',
      })
      expect(metadata.sessions[0].segments).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: 'app/layout.tsx' }),
          expect.objectContaining({ path: 'app/parallel/layout.tsx' }),
          expect.objectContaining({
            path: 'global-error.js',
            isBoundary: true,
            isBuiltin: true,
          }),
          expect.objectContaining({ path: 'app/parallel/@content/page.tsx' }),
          expect.objectContaining({ path: 'app/parallel/@sidebar/page.tsx' }),
          expect.objectContaining({ path: 'app/parallel/page.tsx' }),
        ])
      )
    })

    test('should handle multiple browser sessions', async () => {
      // Open two browser tabs using standalone sessions for true concurrent tabs
      const session1 = await launchStandaloneSession(next.url, '/')
      const session2 = await launchStandaloneSession(next.url, '/parallel')

      try {
        await setTimeout(1000)

        let metadata: any
        await expect(async () => {
          const sessionId = 'test-multi-' + Date.now()
          metadata = await readPageMetadata(next.url, sessionId)
          expect(metadata.sessions.length).toBeGreaterThanOrEqual(2)
          // Ensure both our sessions are present
          const urls = metadata.sessions.map((s: any) => s.url)
          expect(urls).toContain('/')
          expect(urls).toContain('/parallel')
        }).toPass({ timeout: 3_000 })

        // Find each session's metadata
        const rootSession = metadata.sessions.find((s: any) => s.url === '/')
        const parallelSession = metadata.sessions.find((s: any) => s.url === '/parallel')

        expect(rootSession).toMatchObject({
          url: '/',
          routerType: 'app',
        })
        expect(rootSession.segments).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ path: 'app/layout.tsx' }),
            expect.objectContaining({ path: 'app/page.tsx' }),
          ])
        )

        expect(parallelSession).toMatchObject({
          url: '/parallel',
          routerType: 'app',
        })
        expect(parallelSession.segments).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ path: 'app/layout.tsx' }),
            expect.objectContaining({ path: 'app/parallel/layout.tsx' }),
            expect.objectContaining({ path: 'app/parallel/@content/page.tsx' }),
            expect.objectContaining({ path: 'app/parallel/@sidebar/page.tsx' }),
            expect.objectContaining({ path: 'app/parallel/page.tsx' }),
          ])
        )
      } finally {
        // Clean up sessions
        await session1.close()
        await session2.close()
      }
    })

    test('should count multiple browser tabs with the same URL separately', async () => {
      await setTimeout(500)

      const session1 = await launchStandaloneSession(next.url, '/')
      const session2 = await launchStandaloneSession(next.url, '/')

      try {
        await setTimeout(1000)

        let metadata: any
        await expect(async () => {
          const sessionId = 'test-same-url-' + Date.now()
          metadata = await readPageMetadata(next.url, sessionId)
          const rootSessions = metadata.sessions.filter((s: any) => s.url === '/').length
          expect(rootSessions).toBeGreaterThanOrEqual(2)
        }).toPass({ timeout: 3_000 })

        const rootSessions = metadata.sessions.filter((s: any) => s.url === '/').length
        expect(rootSessions).toBeGreaterThanOrEqual(2)
      } finally {
        await session1.close()
        await session2.close()
      }
    })
  })

  test.describe('pages router', () => {
    const next = createNextApp({
      source: 'test/development/mcp-server/mcp-server-get-page-metadata.test.ts',
      setup: { files: fileRef('fixtures/pages-router-template') },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should return metadata showing pages router type', async ({ browser }) => {
      await openPage(browser, next, '/')

      let metadata: any
      await expect(async () => {
        const sessionId = 'test-pages-' + Date.now()
        metadata = await readPageMetadata(next.url, sessionId)
        expect(metadata.sessions).toHaveLength(1)
      }).toPass({ timeout: 3_000 })

      expect(metadata.sessions[0]).toMatchObject({
        url: '/',
        routerType: 'pages',
        segments: [],
      })
    })

    test('should show pages router type for about page', async ({ browser }) => {
      await openPage(browser, next, '/about')

      let metadata: any
      await expect(async () => {
        const sessionId = 'test-pages-about-' + Date.now()
        metadata = await readPageMetadata(next.url, sessionId)
        expect(metadata.sessions).toHaveLength(1)
      }).toPass({ timeout: 3_000 })

      expect(metadata.sessions[0]).toMatchObject({
        url: '/about',
        routerType: 'pages',
        segments: [],
      })
    })
  })
})
