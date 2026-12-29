// Ported from test/e2e/app-dir/proxy-missing-export/proxy-aliased-handler.test.ts
// Sandbox: fresh webpack
import { testInvalidProxyExport } from './proxy-export.util.ts'

testInvalidProxyExport(
  'test/e2e/app-dir/proxy-missing-export/proxy-aliased-handler.test.ts',
  'aliased-handler'
)
