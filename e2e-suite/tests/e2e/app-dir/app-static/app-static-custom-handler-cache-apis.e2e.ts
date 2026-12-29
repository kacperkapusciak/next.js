// Ported from test/e2e/app-dir/app-static/app-static-custom-handler-cache-apis.test.ts
// Sandbox: fresh
import { registerCacheApis, withCustomCacheHandler } from './app-static-variants.util.ts'

withCustomCacheHandler(() => {
  registerCacheApis('test/e2e/app-dir/app-static/app-static-custom-handler-cache-apis.test.ts')
})
