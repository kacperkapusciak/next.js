// Ported from test/development/basic/misc.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

for (const basePath of ['', '/docs']) {
  test.describe(`misc basic dev tests, basePath: "${basePath}"`, () => {
    const next = createNextApp({
      source: 'test/development/basic/misc.test.ts',
      setup: {
        files: {
          pages: fileRef('misc/pages'),
          public: fileRef('misc/public'),
        },
        nextConfig: {
          basePath,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should set process.env.NODE_ENV in development', async ({ browser }) => {
      await openPage(browser, next, basePath + '/process-env')
      await expect(browser.locator('#node-env')).toHaveText('development')
    })

    test('should allow access to public files', async () => {
      const data = await (await fetch(next.url + basePath + '/data/data.txt')).text()
      expect(data).toBe('data')

      const legacy = await (await fetch(next.url + basePath + '/static/legacy.txt')).text()
      expect(legacy).toContain('new static folder')
    })

    test.describe('With Security Related Issues', () => {
      test('should not allow accessing files outside .next/static and .next/server directory', async () => {
        const pathsToCheck = [
          basePath + '/_next/static/../BUILD_ID',
          basePath + '/_next/static/../routes-manifest.json',
        ]
        for (const path of pathsToCheck) {
          const res = await fetch(next.url + path)
          const text = await res.text()
          try {
            expect(res.status).toBe(404)
            expect(text).toMatch(/This page could not be found/)
          } catch (err) {
            throw new Error(`Path ${path} accessible from the browser`)
          }
        }
      })

      test('should handle encoded / value for trailing slash correctly', async () => {
        const res = await fetch(next.url + basePath + '/%2fexample.com/', {
          redirect: 'manual',
        })

        const { pathname, hostname } = new URL(res.headers.get('location') || '', res.url)
        expect(res.status).toBe(308)
        expect(pathname).toBe(basePath + '/%2fexample.com')
        expect(hostname).not.toBe('example.com')
        const text = await res.text()
        expect(text).toEqual(basePath + '/%2fexample.com')
      })
    })
  })
}
