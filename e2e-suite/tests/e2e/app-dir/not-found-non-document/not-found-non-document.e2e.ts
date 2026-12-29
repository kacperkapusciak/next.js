// Ported from test/e2e/app-dir/not-found-non-document/not-found-non-document.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('not-found-non-document', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/not-found-non-document/not-found-non-document.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('returns a plain text 404 for subresource requests to unknown paths', async () => {
    const outputIndex = (await next.get<string>('cliOutput')).length
    const res = await fetch(next.url + '/web-app-manifest-192x192.png', {
      headers: {
        accept: 'image/avif,image/webp,image/png,image/svg+xml,image/*;q=0.8',
        'sec-fetch-dest': 'image',
        'sec-fetch-mode': 'no-cors',
        'sec-fetch-site': 'same-origin',
      },
    })
    expect(res.status).toBe(404)
    if (isNextDeploy) {
      // The build emits a prerendered not-found page, and the deployed
      // routing layer serves it without invoking Next.js.
      // TODO: It might be good to align the CDN behavior so subresource
      // requests to unknown paths get the plain text 404 when deployed too.
      expect(res.headers.get('content-type')).toContain('text/html')
    } else {
      expect(res.headers.get('content-type')).toContain('text/plain')
      expect(res.headers.get('cache-control')).toBe(
        'private, no-cache, no-store, max-age=0, must-revalidate'
      )
      expect(await res.text()).toBe('Not Found')
      expect((await next.get<string>('cliOutput')).slice(outputIndex)).not.toContain(
        '__not-found-component-rendered__'
      )
    }
  })

  test('returns a plain text 404 for font and manifest requests to unknown paths', async () => {
    for (const dest of ['font', 'manifest']) {
      const res = await fetch(`${next.url}/missing-${dest}`, {
        headers: {
          'sec-fetch-dest': dest,
          'sec-fetch-mode': 'no-cors',
          'sec-fetch-site': 'same-origin',
        },
      })
      expect(res.status).toBe(404)
      if (isNextDeploy) {
        // The build emits a prerendered not-found page, and the deployed
        // routing layer serves it without invoking Next.js.
        // TODO: It might be good to align the CDN behavior so subresource
        // requests to unknown paths get the plain text 404 when deployed too.
        expect(res.headers.get('content-type')).toContain('text/html')
      } else {
        expect(res.headers.get('content-type')).toContain('text/plain')
        expect(res.headers.get('cache-control')).toBe(
          'private, no-cache, no-store, max-age=0, must-revalidate'
        )
        expect(await res.text()).toBe('Not Found')
      }
    }
  })

  test('renders the not-found page for document requests to unknown paths', async () => {
    const res = await fetch(next.url + '/does-not-exist', {
      headers: {
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'sec-fetch-dest': 'document',
        'sec-fetch-mode': 'navigate',
        'sec-fetch-site': 'none',
      },
    })
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).toContain('text/html')
    expect(await res.text()).toContain('custom not found page')
  })

  test('renders the not-found page for requests without sec-fetch-dest', async () => {
    const res = await fetch(next.url + '/does-not-exist')
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).toContain('text/html')
    expect(await res.text()).toContain('custom not found page')
  })

  test('renders the not-found page for fetch requests to unknown paths', async () => {
    const res = await fetch(next.url + '/does-not-exist', {
      headers: {
        'sec-fetch-dest': 'empty',
        'sec-fetch-mode': 'cors',
        'sec-fetch-site': 'same-origin',
      },
    })
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).toContain('text/html')
    expect(await res.text()).toContain('custom not found page')
  })

  test('renders the not-found page on client navigation to unknown paths', async ({ browser }) => {
    await openPage(browser, next, '/')
    await browser.locator('#link-to-missing').click({ timeout: 5_000 })
    await expect(browser.locator('h1').first()).toHaveText('custom not found page', {
      timeout: 3_000,
    })
  })
})
