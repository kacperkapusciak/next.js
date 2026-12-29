// Ported from test/e2e/filesystempublicroutes/filesystempublicroutes.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev, regExp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

// `exportPathMap` + `useFileSystemPublicRoutes: false` is a dev-only routing
// behavior; the custom server runs `next({ dev: true })` so production mode is
// not exercised by the original integration test.
test.describe('FileSystemPublicRoutes', { skip: !isNextDev && 'dev only' }, () => {
  const next = createNextApp({
    source: 'test/e2e/filesystempublicroutes/filesystempublicroutes.test.ts',
    setup: {
      startCommand: 'node server.js',
      serverReadyPattern: regExp(/- Local:/),
      dependencies: {
        'get-port': '5.1.1',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not route to the index page', async () => {
    const res = await fetch(next.url + '/')
    expect(res.status).toBe(404)
    const body = await res.text()
    expect(body).toMatch(/404/)
  })

  test('should route to exportPathMap defined routes in development', async () => {
    const res = await fetch(next.url + '/exportpathmap-route')
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toMatch(/exportpathmap was here/)
  })

  test('should serve JavaScript files correctly', async ({ browser }) => {
    await openPage(browser, next, '/exportpathmap-route')
    await expect(browser.locator('#page-was-loaded')).toHaveText('Hello World', {
      timeout: 10_000,
    })
  })

  test('should route to public folder files', async () => {
    const res = await fetch(next.url + '/hello.txt')
    expect(res.status).toBe(200)
    const body = await res.text()
    expect(body).toMatch(/hello/)
  })
})
