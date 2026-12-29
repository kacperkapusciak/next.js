// Ported from test/e2e/app-dir/app-static/app-static-custom-handler-routing.test.ts
// Sandbox: fresh
import { registerRouting, withCustomCacheHandler } from './app-static-variants.util.ts'

withCustomCacheHandler(() => {
  registerRouting('test/e2e/app-dir/app-static/app-static-custom-handler-routing.test.ts')
})
