// Ported from test/e2e/streaming-ssr-edge/streaming-ssr-edge.test.ts
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

async function resolveStreamResponse(
  response: Response,
  onData: (text: string, result: string) => void = () => {}
) {
  let result = ''

  const decoder = new TextDecoder()
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    const text = decoder.decode(chunk, { stream: true })
    result += text
    onData(text, result)
  }
  result += decoder.decode()
  return result
}

test.describe('streaming-ssr-edge', () => {
  const next = createNextApp({
    source: 'test/e2e/streaming-ssr-edge/streaming-ssr-edge.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test('should support streaming for fizz response', async ({ browser }) => {
    async function testStreamingResponse(browser: Browser, pathname: string) {
      const response = await fetch(next.url + pathname)
      let gotFallback = false
      let gotData = false

      await resolveStreamResponse(response, (_, result) => {
        gotData = result.includes('next_streaming_data')
        if (!gotFallback) {
          gotFallback = result.includes('next_streaming_fallback')
          if (gotFallback) {
            expect(gotData).toBe(false)
          }
        }
      })

      // Streaming is disabled for pages, no fallback should be rendered.
      expect(gotFallback).toBe(false)
      expect(gotData).toBe(true)

      // Should end up with "next_streaming_data".
      await openPage(browser, next, pathname)
      const content = await browser.evaluate(`window.document.body.innerText`)
      expect(content).toBe('next_streaming_data')
    }

    await testStreamingResponse(browser, '/streaming')
    await testStreamingResponse(browser, '/streaming-single-export')
  })

  test('should not stream to crawlers or google pagerender bot', async () => {
    const res1 = await fetch(next.url + '/streaming', {
      headers: {
        'user-agent': 'Googlebot',
      },
    })

    const res2 = await fetch(next.url + '/streaming', {
      headers: {
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/56.0.2924.87 Safari/537.36 Google-PageRenderer Google (+https://developers.google.com/+/web/snippet/)',
      },
    })
    let flushCount = 0
    await resolveStreamResponse(res2, () => {
      flushCount++
    })
    expect(flushCount).toBe(1)
    const html = await res1.text()
    const body = cheerio.load(html)('#__next')
    // Resolve data instead of fallback
    expect(body.text()).toBe('next_streaming_data')

    expect(res1.headers.get('etag')).toBeDefined()
    expect(res2.headers.get('etag')).toBeDefined()
  })

  test('should render 500 error from gIP correctly', async () => {
    const html = await render('/err')
    if (next.isNextDev) {
      // In development mode it should show the error popup.
      expect(html).toContain('Error: gip-oops')
    } else {
      expect(html).toContain('custom-500-page')
    }
  })

  test('should render 500 error from render function correctly', async () => {
    const html = await render('/err/render')
    if (next.isNextDev) {
      // In development mode it should show the error popup.
      expect(html).toContain('Error: oops')
    } else {
      expect(html).toContain('custom-500-page')
    }
  })

  test('should render fallback if error raised from suspense during streaming', async () => {
    const html = await render('/err/suspense')
    expect(html).toContain('error-fallback')
  })
})
