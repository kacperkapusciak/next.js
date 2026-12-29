// Ported from test/e2e/import-conditions/import-conditions.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

const middlewareHeaders = (response: Response) => ({
  react: response.headers.get('x-react-condition'),
  serverFavoringBrowser: response.headers.get('x-server-favoring-browser-condition'),
  serverFavoringEdge: response.headers.get('x-server-favoring-edge-condition'),
})

const readOutput = async (browser: Browser) =>
  JSON.parse((await browser.locator('output').textContent()) ?? '')

test.describe('react version', () => {
  const next = createNextApp({
    source: 'test/e2e/import-conditions/import-conditions.test.ts',
    setup: {
      dependencies: {
        'library-with-exports': 'link:./library-with-exports',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('Pages Router page headers with edge runtime', async () => {
    const response = await fetch(next.url + '/pages/edge-page')

    expect(middlewareHeaders(response)).toEqual({
      react: 'react-server',
      serverFavoringBrowser: 'browser',
      serverFavoringEdge: 'edge-light',
    })
  })

  test('Pages Router page with edge runtime', async ({ browser }) => {
    await openPage(browser, next, '/pages/edge-page')

    await expect
      .poll(() => readOutput(browser))
      .toEqual({
        server: {
          react: 'default',
          serverFavoringBrowser: 'browser',
          serverFavoringEdge: 'edge-light',
        },
        client: {
          react: 'default',
          serverFavoringBrowser: 'browser',
          serverFavoringEdge: 'browser',
        },
      })
  })

  test('Pages Router page headers with nodejs runtime', async () => {
    const response = await fetch(next.url + '/pages/node-page')

    expect(middlewareHeaders(response)).toEqual({
      react: 'react-server',
      serverFavoringBrowser: 'browser',
      serverFavoringEdge: 'edge-light',
    })
  })

  test('Pages Router page with nodejs runtime after hydration', async ({ browser }) => {
    await openPage(browser, next, '/pages/node-page')

    await expect
      .poll(() => readOutput(browser))
      .toEqual({
        server: {
          react: 'default',
          serverFavoringBrowser: 'node',
          serverFavoringEdge: 'node',
        },
        client: {
          react: 'default',
          serverFavoringBrowser: 'browser',
          serverFavoringEdge: 'browser',
        },
      })
  })

  test('Pages Router API route with nodejs runtime', async () => {
    const response = await fetch(next.url + '/api/node-route')
    const apiConditions = await response.json()
    expect({ apiConditions, middlewareHeaders: middlewareHeaders(response) }).toEqual({
      apiConditions: {
        react: 'default',
        serverFavoringBrowser: 'node',
        serverFavoringEdge: 'node',
      },
      middlewareHeaders: {
        react: 'react-server',
        serverFavoringBrowser: 'browser',
        serverFavoringEdge: 'edge-light',
      },
    })
  })

  test('Pages Router API route with edge runtime', async () => {
    const response = await fetch(next.url + '/api/edge-route')
    const apiConditions = await response.json()
    expect({ apiConditions, middlewareHeaders: middlewareHeaders(response) }).toEqual({
      apiConditions: {
        react: 'default',
        serverFavoringBrowser: 'browser',
        serverFavoringEdge: 'edge-light',
      },
      middlewareHeaders: {
        react: 'react-server',
        serverFavoringBrowser: 'browser',
        serverFavoringEdge: 'edge-light',
      },
    })
  })

  test('App Router page headers with edge runtime', async () => {
    const response = await fetch(next.url + '/app/edge-page')

    expect(middlewareHeaders(response)).toEqual({
      react: 'react-server',
      serverFavoringBrowser: 'browser',
      serverFavoringEdge: 'edge-light',
    })
  })

  test('App Router page with edge runtime', async ({ browser }) => {
    await openPage(browser, next, '/app/edge-page')

    await browser.locator('input[type="submit"]').click()
    await browser.locator('output[aria-busy="false"]').waitFor({ timeout: 10_000 })

    await expect
      .poll(() => readOutput(browser))
      .toEqual({
        server: {
          react: 'react-server',
          serverFavoringBrowser: 'browser',
          serverFavoringEdge: 'edge-light',
        },
        client: {
          react: 'default',
          serverFavoringBrowser: 'browser',
          serverFavoringEdge: 'browser',
        },
        action: {
          react: 'react-server',
          serverFavoringBrowser: 'browser',
          serverFavoringEdge: 'edge-light',
        },
      })
  })

  test('App Router page headers with nodejs runtime', async () => {
    const response = await fetch(next.url + '/app/node-page')

    expect(middlewareHeaders(response)).toEqual({
      react: 'react-server',
      serverFavoringBrowser: 'browser',
      serverFavoringEdge: 'edge-light',
    })
  })

  test('App Router page with nodejs runtime', async ({ browser }) => {
    await openPage(browser, next, '/app/node-page')

    await browser.locator('input[type="submit"]').click()
    await browser.locator('output[aria-busy="false"]').waitFor({ timeout: 10_000 })

    await expect
      .poll(() => readOutput(browser))
      .toEqual({
        server: {
          react: 'react-server',
          serverFavoringBrowser: 'node',
          serverFavoringEdge: 'node',
        },
        client: {
          react: 'default',
          serverFavoringBrowser: 'browser',
          serverFavoringEdge: 'browser',
        },
        action: {
          react: 'react-server',
          serverFavoringBrowser: 'node',
          serverFavoringEdge: 'node',
        },
      })
  })

  test('App Router Route Handler with nodejs runtime', async () => {
    const response = await fetch(next.url + '/node-route')
    const data = await response.json()
    expect({ data, middlewareHeaders: middlewareHeaders(response) }).toEqual({
      data: {
        react: 'react-server',
        serverFavoringBrowser: 'node',
        serverFavoringEdge: 'node',
      },
      middlewareHeaders: {
        react: 'react-server',
        serverFavoringBrowser: 'browser',
        serverFavoringEdge: 'edge-light',
      },
    })
  })

  test('App Router Route Handler with edge runtime', async () => {
    const response = await fetch(next.url + '/edge-route')
    const data = await response.json()
    expect({ data, middlewareHeaders: middlewareHeaders(response) }).toEqual({
      data: {
        react: 'react-server',
        serverFavoringBrowser: 'browser',
        serverFavoringEdge: 'edge-light',
      },
      middlewareHeaders: {
        react: 'react-server',
        serverFavoringBrowser: 'browser',
        serverFavoringEdge: 'edge-light',
      },
    })
  })
})
