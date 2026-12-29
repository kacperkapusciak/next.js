import { expect } from 'e2e'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

/** Reads `/partial?stream=1` until its fallback arrives, and checks that the metadata came first. */
export async function expectBlockingMetadata(url: string, userAgent: string) {
  const abortController = new AbortController()
  let body: ReadableStream<Uint8Array> | undefined

  try {
    const res = await fetch(url + '/partial?stream=1', {
      headers: {
        'user-agent': userAgent,
      },
      signal: abortController.signal,
    })

    expect(res.status).toBe(200)
    if (!isNextDeploy) {
      expect(res.headers.get('x-nextjs-postponed')).toBeNull()
    }
    expect(res.body).not.toBeNull()

    body = res.body!
    let initialHtml = ''

    for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
      initialHtml += Buffer.from(chunk).toString()
      if (initialHtml.includes('dynamic-fallback')) {
        break
      }
    }

    expect(initialHtml).toContain('<title>dynamic title</title>')
    expect(initialHtml).toContain('dynamic-fallback')
    expect(initialHtml).not.toContain('dynamic-content')
  } finally {
    abortController.abort()
    body?.cancel().catch(() => {})
  }
}
