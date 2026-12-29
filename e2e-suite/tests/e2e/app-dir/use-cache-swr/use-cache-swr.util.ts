import { stripVTControlCharacters } from 'node:util'
import { test } from '@e2e-dev/web'
import { createNextApp, isNextDev } from '../../../../support/next-app.ts'
import { loadRepoHelper } from '../../../../support/overlay.ts'

// Ports the source folder's `../use-cache-swr-test-utils.ts`.

const { findPort } = await loadRepoHelper<
  typeof import('../../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')
const { createTestDataServer } = await loadRepoHelper<
  typeof import('../../../../../test/lib/test-data-service/writer.ts')
>('test/lib/test-data-service/writer.ts')

export function setupUseCacheSWR(source: string) {
  const env: Record<string, string> = { NEXT_PRIVATE_DEBUG_CACHE: '1' }
  const next = createNextApp({ source, setup: { skipStart: true, env } })

  // Each data-service request produces a new value. Holding the tested key
  // pauses background revalidation. Holding foregroundCacheKey pauses a
  // separate cold fill so the final prerender cannot start yet.
  const dataRequestCountsByKey = new Map<string, number>()
  const heldResponseKeys = new Set<string>()
  const pendingResponseResolversByKey = new Map<string, Array<() => void>>()
  let dataServer: ReturnType<typeof createTestDataServer>

  function releaseDataResponses(key: string) {
    heldResponseKeys.delete(key)
    pendingResponseResolversByKey.get(key)?.forEach((resolveResponse) => {
      resolveResponse()
    })
    pendingResponseResolversByKey.delete(key)
  }

  test.beforeAll(async () => {
    dataServer = createTestDataServer((key, response) => {
      const requestCount = (dataRequestCountsByKey.get(key) ?? 0) + 1
      dataRequestCountsByKey.set(key, requestCount)
      const resolveResponse = () => response.resolve(`${key}-v${requestCount}`)
      if (heldResponseKeys.has(key)) {
        const responseResolvers = pendingResponseResolversByKey.get(key) ?? []
        responseResolvers.push(resolveResponse)
        pendingResponseResolversByKey.set(key, responseResolvers)
      } else {
        resolveResponse()
      }
    })
    const port = await findPort()
    dataServer.listen(port)
    env.TEST_DATA_SERVICE_URL = `http://localhost:${port}`
    await next.start()
    await next.call('start')
    if (isNextDev) {
      // Compile both pages before `warmData()` creates the entries under test.
      // Neither request has an `id`, so both pages skip their cached functions.
      await next.call('render', '/caller-context')
      await next.call('render', '/caller-context/foreground-first')
    }
  })
  test.afterAll(async () => {
    dataServer?.close()
    await next.stop()
  })

  return { next, dataRequestCountsByKey, heldResponseKeys, releaseDataResponses }
}

export function getCacheOutput(output: string) {
  return stripVTControlCharacters(output)
    .split('\n')
    .filter((line) => !line.includes(' Cache '))
    .join('\n')
}

/** `toIncludeRepeated()` compiles its argument as a regular expression too. */
export const countMatches = (text: string, pattern: string) =>
  text.match(new RegExp(pattern, 'g'))?.length ?? 0
