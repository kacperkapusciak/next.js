// Ported from test/e2e/app-dir/app-static/app-static-custom-handler-fetch-cache.test.ts
// Sandbox: fresh
import { registerFetchCache, withCustomCacheHandler } from './app-static-variants.util.ts'

withCustomCacheHandler(() => {
  registerFetchCache('test/e2e/app-dir/app-static/app-static-custom-handler-fetch-cache.test.ts')
})
