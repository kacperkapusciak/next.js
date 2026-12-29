// Ported from test/e2e/app-dir/use-server-inserted-html/use-server-inserted-html.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'

async function resolveStreamResponse(response: Response, onData: (chunk: string) => void) {
  let result = ''

  const decoder = new TextDecoder()
  for await (const chunk of response.body!) {
    const text = decoder.decode(chunk, { stream: true })
    result += text
    onData(text)
  }
  result += decoder.decode()
  return result
}

test.describe('use-server-inserted-html', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/use-server-inserted-html/use-server-inserted-html.test.ts',
    setup: {
      dependencies: {
        // TODO: Temporarily pinned due to https://github.com/styled-components/styled-components/issues/5667
        // which is breaking deployment tests
        'styled-components': '6.3.9',
        'server-only': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) => cheerio.load(await (await fetch(next.url + path)).text())

  test('should render initial styles of css-in-js in nodejs SSR correctly', async () => {
    const $ = await render$('/css-in-js')
    const head = $('head').html()

    // from styled-jsx

    expect(head).toMatch(/{color:(\s*)purple;?}/) // styled-jsx/style
    expect(head).toMatch(/{color:(\s*)(?:hotpink|#ff69b4);?}/) // styled-jsx/css

    // from styled-components
    expect(head).toMatch(/{color:(\s*)(?:blue|#00f);?}/)
  })

  test('should render initial styles of css-in-js in edge SSR correctly', async () => {
    const $ = await render$('/css-in-js/edge')
    const head = $('head').html()

    // from styled-jsx
    expect(head).toMatch(/{color:(\s*)purple;?}/) // styled-jsx/style
    expect(head).toMatch(/{color:(\s*)(?:hotpink|#ff69b4);?}/) // styled-jsx/css

    // from styled-components
    expect(head).toMatch(/{color:(\s*)(?:blue|#00f);?}/)
  })

  test('should render css-in-js suspense boundary correctly', async () => {
    const response = await fetch(next.url + '/css-in-js/suspense')
    const results: string[] = []

    await resolveStreamResponse(response, (chunk) => {
      const isSuspenseyDataResolved = /<style[^<>]*>(\s)*.+{padding:2px;(\s)*color:orange;}/.test(
        chunk
      )
      if (isSuspenseyDataResolved) results.push('data')

      // check if rsc refresh script for suspense show up, the test content could change with react version
      const hasRCScript = /\$RC=function/.test(chunk)
      if (hasRCScript) results.push('refresh-script')

      const isFallbackResolved = chunk.includes('$test-fallback-sentinel')
      if (isFallbackResolved) results.push('fallback')
    })

    expect(results).toEqual(['fallback', 'data', 'refresh-script'])
    // The source also has a commented-out browser check of this page, blocked on
    // streaming/suspense support in its browser helper.
  })
})
