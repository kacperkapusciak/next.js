// Ported from test/e2e/next-image-legacy/unicode/unicode.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

async function imageSrc(browser: Browser, selector: string) {
  const image = browser.locator(selector)
  await image.waitFor({ timeout: 5_000 })
  return image.getAttribute('src')
}

test.describe('Image Component Unicode Image URL', () => {
  const next = createNextApp({ source: 'test/e2e/next-image-legacy/unicode/unicode.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should load static unicode image', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await imageSrc(browser, '#static')
    expect(src).toMatch(
      /_next%2Fstatic%2F(immutable%2F)?media%2F%C3%A4%C3%B6%C3%BC%C5%A1%C4%8D%C5%99%C3%AD(.+)png/
    )
    const res = await fetch(new URL(src!, next.url))
    expect(res.status).toBe(200)
  })

  test('should load internal unicode image', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await imageSrc(browser, '#internal')
    expect(src).toContain('/_next/image?url=%2F%C3%A4%C3%B6%C3%BC%C5%A1%C4%8D%C5%99%C3%AD.png')
    const res = await fetch(new URL(src!, next.url))
    expect(res.status).toBe(200)
  })

  test('should load external unicode image', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await imageSrc(browser, '#external')
    expect(src).toContain(
      '/_next/image?url=https%3A%2F%2Fimage-optimization-test.vercel.app%2F%C3%A4%C3%B6%C3%BC%C5%A1%C4%8D%C5%99%C3%AD.png'
    )
    const res = await fetch(new URL(src!, next.url))
    expect(res.status).toBe(200)
  })

  test('should load internal image with space', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await imageSrc(browser, '#internal-space')
    expect(src).toContain('/_next/image?url=%2Fhello%2520world.jpg')
    const res = await fetch(new URL(src!, next.url))
    expect(res.status).toBe(200)
  })

  test('should load external image with space', async ({ browser }) => {
    await openPage(browser, next, '/')
    const src = await imageSrc(browser, '#external-space')
    expect(src).toContain(
      '/_next/image?url=https%3A%2F%2Fimage-optimization-test.vercel.app%2Fhello%2520world.jpg'
    )
    const res = await fetch(new URL(src!, next.url))
    expect(res.status).toBe(200)
  })
})
