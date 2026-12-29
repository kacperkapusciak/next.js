// Ported from test/e2e/not-found-revalidate/not-found-revalidate.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { render$, retry } from '../element-reads.util.ts'

test.describe('SSG notFound revalidate', () => {
  for (const type of ['static', 'dynamic']) {
    test.describe(`${type} 404`, () => {
      const next = createNextApp({
        source: 'test/e2e/not-found-revalidate/not-found-revalidate.test.ts',
        setup: {
          dependencies: { 'fs-extra': 'latest' },
          overrideFiles:
            type === 'dynamic'
              ? {
                  'pages/404.js': `export default function Page(props) {
  return (
    <>
      <p id="not-found">404 page</p>
      <p id="props">{JSON.stringify({notFound: true})}</p>
    </>
  )
}
`,
                }
              : undefined,
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test('should correctly render 404', async () => {
        {
          let res = await fetch(next.url + '/always-not-found/first')
          let $ = await render$(next, '/always-not-found/first')
          expect(res.status).toBe(404)
          expect($('#not-found').text()).toBe('404 page')
        }
        {
          let res = await fetch(next.url + '/always-not-found/second')
          let $ = await render$(next, '/always-not-found/second')
          expect(res.status).toBe(404)
          expect($('#not-found').text()).toBe('404 page')
        }
        {
          let res = await fetch(next.url + '/always-not-found')
          let $ = await render$(next, '/always-not-found')
          expect(res.status).toBe(404)
          expect($('#not-found').text()).toBe('404 page')
        }
      })

      // TODO these currently rely on local FS modifications, but should ideally also run when deployed
      if (process.env.NEXT_TEST_MODE === 'start') {
        test('should revalidate page when notFound returned during build', async () => {
          let res = await fetch(next.url + '/initial-not-found/first')
          let $ = await render$(next, '/initial-not-found/first')
          expect(res.status).toBe(404)
          expect($('#not-found').text()).toBe('404 page')

          res = await fetch(next.url + '/initial-not-found/second')
          $ = await render$(next, '/initial-not-found/second')
          expect(res.status).toBe(404)
          expect($('#not-found').text()).toBe('404 page')

          res = await fetch(next.url + '/initial-not-found')
          $ = await render$(next, '/initial-not-found')
          expect(res.status).toBe(404)
          expect($('#not-found').text()).toBe('404 page')

          await next.patchFile('data.txt', '200')

          try {
            await retry(async () => {
              const r = await fetch(next.url + '/initial-not-found/first')
              const $r = await render$(next, '/initial-not-found/first')
              expect(r.status).toBe(200)
              expect($r('#data').text()).toBe('200')
            })

            await retry(async () => {
              const r = await fetch(next.url + '/initial-not-found/second')
              const $r = await render$(next, '/initial-not-found/second')
              expect(r.status).toBe(200)
              expect($r('#data').text()).toBe('200')
            })

            await retry(async () => {
              const r = await fetch(next.url + '/initial-not-found')
              const $r = await render$(next, '/initial-not-found')
              expect(r.status).toBe(200)
              expect($r('#data').text()).toBe('200')
            })
          } finally {
            await next.patchFile('data.txt', '404')
          }
        })

        test('should revalidate after notFound is returned for fallback: blocking', async () => {
          let res = await fetch(next.url + '/fallback-blocking/hello')
          let $ = await render$(next, '/fallback-blocking/hello')

          expect(res.headers.get('cache-control')).toBe(
            isNextDev ? 'no-store' : 's-maxage=1, stale-while-revalidate=31535999'
          )
          expect(res.status).toBe(404)
          expect(JSON.parse($('#props').text()).notFound).toBe(true)

          await retry(async () => {
            res = await fetch(next.url + '/fallback-blocking/hello')
            $ = await render$(next, '/fallback-blocking/hello')
            expect(res.headers.get('cache-control')).toBe(
              isNextDev ? 'no-store' : 's-maxage=1, stale-while-revalidate=31535999'
            )
            expect(res.status).toBe(200)
            const p = JSON.parse($('#props').text())
            expect(p.found).toBe(true)
            expect(p.params).toEqual({ slug: 'hello' })
            expect(isNaN(p.random)).toBe(false)
          })

          const props = JSON.parse($('#props').text())

          await retry(async () => {
            const r = await fetch(next.url + '/fallback-blocking/hello')
            const $r = await render$(next, '/fallback-blocking/hello')
            const p = JSON.parse($r('#props').text())
            expect(r.headers.get('cache-control')).toBe(
              isNextDev ? 'no-store' : 's-maxage=1, stale-while-revalidate=31535999'
            )
            expect(r.status).toBe(200)
            expect(p.found).toBe(true)
            expect(p.params).toEqual({ slug: 'hello' })
            expect(isNaN(p.random)).toBe(false)
            expect(p.random).not.toBe(props.random)
          })
        })

        test('should revalidate after notFound is returned for fallback: true', async ({
          browser,
        }) => {
          await openPage(browser, next, '/fallback-true/world')
          await browser.locator('#not-found').waitFor({ timeout: 10_000 })

          await retry(async () => {
            const res = await fetch(next.url + '/fallback-true/world')
            expect(res.headers.get('cache-control')).toBe(
              isNextDev ? 'no-store' : 's-maxage=1, stale-while-revalidate=31535999'
            )
            expect(res.status).toBe(404)
            const $ = await render$(next, '/fallback-true/world')
            expect(JSON.parse($('#props').text()).notFound).toBe(true)
          })

          await retry(async () => {
            const res = await fetch(next.url + '/fallback-true/world')
            const $ = await render$(next, '/fallback-true/world')
            const props = JSON.parse($('#props').text())
            expect(res.headers.get('cache-control')).toBe(
              isNextDev ? 'no-store' : 's-maxage=1, stale-while-revalidate=31535999'
            )
            expect(res.status).toBe(200)
            expect(props.found).toBe(true)
            expect(props.params).toEqual({ slug: 'world' })
            expect(isNaN(props.random)).toBe(false)
          })

          const $ = await render$(next, '/fallback-true/world')
          const props = JSON.parse($('#props').text())

          await retry(async () => {
            const r = await fetch(next.url + '/fallback-true/world')
            const $r = await render$(next, '/fallback-true/world')
            const props3 = JSON.parse($r('#props').text())
            expect(r.headers.get('cache-control')).toBe(
              isNextDev ? 'no-store' : 's-maxage=1, stale-while-revalidate=31535999'
            )
            expect(r.status).toBe(200)
            expect(props3.found).toBe(true)
            expect(props3.params).toEqual({ slug: 'world' })
            expect(isNaN(props3.random)).toBe(false)
            expect(props3.random).not.toBe(props.random)
          })
        })
      }
    })
  }
})
