// Ported from test/e2e/app-dir/proxy-missing-export/proxy-named-middleware.test.ts
// Sandbox: fresh webpack
import { testInvalidProxyExport } from './proxy-export.util.ts'

testInvalidProxyExport(
  'test/e2e/app-dir/proxy-missing-export/proxy-named-middleware.test.ts',
  'named-middleware'
)
