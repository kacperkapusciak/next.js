import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import {
  registerCacheApiTests,
  registerFetchCacheTests,
  registerRoutingTests,
  registerStreamingTests,
  setupAppStatic,
} from './app-static.util.ts'

/**
 * `process.env.CUSTOM_CACHE_HANDLER = '1'` at the top of a source. The shared bodies
 * read it while collecting and while running, so it is set for both, and restored
 * for the files that share this process.
 */
export function withCustomCacheHandler(register: () => void) {
  const previous = process.env.CUSTOM_CACHE_HANDLER
  const set = () => {
    process.env.CUSTOM_CACHE_HANDLER = '1'
  }
  const restore = () => {
    if (previous === undefined) delete process.env.CUSTOM_CACHE_HANDLER
    else process.env.CUSTOM_CACHE_HANDLER = previous
  }

  test.beforeAll(set)
  test.afterAll(restore)
  set()
  try {
    register()
  } finally {
    restore()
  }
}

/** The body of test/e2e/app-dir/app-static/app-static-cache-apis.test.ts. */
export function registerCacheApis(source: string) {
  test.describe('app-dir static/dynamic handling', { skip: forceGate('!deploy') }, () => {
    registerCacheApiTests(
      setupAppStatic(source, [
        'app/api/draft-mode',
        'app/api/large-data',
        'app/api/update-tag-error',
        'app/blog',
        'app/dynamic-param-edge',
        'app/force-cache/large-data',
        'app/no-store',
        'app/unstable-cache',
        'app/update-tag-test',
      ])
    )
  })
}

/** The body of test/e2e/app-dir/app-static/app-static-fetch-cache.test.ts. */
export function registerFetchCache(source: string) {
  test.describe('app-dir static/dynamic handling', { skip: forceGate('!deploy') }, () => {
    registerFetchCacheTests(
      setupAppStatic(source, ['app/variable-revalidate', 'app/variable-revalidate-edge', 'lib'])
    )
  })
}

/** The body of test/e2e/app-dir/app-static/app-static-routing.test.ts. */
export function registerRouting(source: string) {
  test.describe('app-dir static/dynamic handling', { skip: forceGate('!deploy') }, () => {
    registerRoutingTests(
      setupAppStatic(source, [
        'app/blog',
        'app/dynamic-no-gen-params',
        'app/dynamic-no-gen-params-ssr',
        'app/hooks',
        'app/ssr-auto',
        'app/ssr-forced',
      ])
    )
  })
}

/** The body of test/e2e/app-dir/app-static/app-static-streaming.test.ts. */
export function registerStreaming(source: string) {
  test.describe('app-dir static/dynamic handling', { skip: forceGate('!deploy') }, () => {
    registerStreamingTests(
      setupAppStatic(source, [
        'app/articles',
        'app/stale-cache-serving',
        'app/stale-cache-serving-edge',
      ])
    )
  })
}
