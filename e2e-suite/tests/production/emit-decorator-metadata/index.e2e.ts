// Ported from test/production/emit-decorator-metadata/index.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('emitDecoratorMetadata SWC option', () => {
  const next = createNextApp({
    source: 'test/production/emit-decorator-metadata/index.test.ts',
    setup: {
      files: fileRef('app'),
      dependencies: {
        'reflect-metadata': '0.1.13',
        'path-to-regexp': '6.2.0',
        tsyringe: '4.6.0',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should compile with emitDecoratorMetadata enabled', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#message')).toHaveText('Hello, world!')
  })

  test('should compile with emitDecoratorMetadata enabled for API', async () => {
    const res = await fetch(next.url + '/api/something')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ message: 'Hello, world!' })
  })
})
