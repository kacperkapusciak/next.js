// Ported from test/e2e/define/define.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('compiler.define', () => {
  const next = createNextApp({
    source: 'test/e2e/define/define.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test.describe('compiler.define', () => {
    test.beforeEach(async ({ browser }) => {
      await openPage(browser, next, '/')
    })

    test('should render the magic variable on server side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server value: foobar')
      await expect(browser.locator('body')).toContainText('Client value: foobar')
    })

    test('should render the magic variable on client side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server value: foobar')
      await expect(browser.locator('body')).toContainText('Client value: foobar')
    })

    test('should render the magic expression on server side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server expr: barbaz')
      await expect(browser.locator('body')).toContainText('Client expr: barbaz')
    })

    test('should render the magic expression on client side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server expr: barbaz')
      await expect(browser.locator('body')).toContainText('Client expr: barbaz')
    })

    test('should render a number variable on server and client side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server number: 42')
      await expect(browser.locator('body')).toContainText('Client number: 42')
    })

    test('should render a boolean variable on server and client side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server boolean: true')
      await expect(browser.locator('body')).toContainText('Client boolean: true')
    })
  })

  test.describe('compiler.defineServer', () => {
    test.beforeEach(async ({ browser }) => {
      await openPage(browser, next, '/with-server-only')
    })

    test('should render the inlined variable on server side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server value: server')
    })

    test('should not render the inlined variable on client side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Client value: not set')
    })

    test('should render the inlined expression on server side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Server expr: serverbarbaz')
    })

    test('should not render the inlined expression on client side', async ({ browser }) => {
      await expect(browser.locator('body')).toContainText('Client expr: not set')
    })
  })
})
