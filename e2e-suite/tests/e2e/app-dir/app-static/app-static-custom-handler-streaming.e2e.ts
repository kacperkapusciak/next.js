// Ported from test/e2e/app-dir/app-static/app-static-custom-handler-streaming.test.ts
// Sandbox: fresh
import { registerStreaming, withCustomCacheHandler } from './app-static-variants.util.ts'

withCustomCacheHandler(() => {
  registerStreaming('test/e2e/app-dir/app-static/app-static-custom-handler-streaming.test.ts')
})
