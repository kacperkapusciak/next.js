// Ported from test/e2e/app-dir/app-static/app-static-custom-handler.test.ts
// Sandbox: fresh webpack
import { registerAppStaticTests } from './app-static-main.util.ts'
import { withCustomCacheHandler } from './app-static-variants.util.ts'

withCustomCacheHandler(() => {
  registerAppStaticTests('test/e2e/app-dir/app-static/app-static-custom-handler.test.ts')
})
