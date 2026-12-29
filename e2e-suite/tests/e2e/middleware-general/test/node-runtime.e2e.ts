// Ported from test/e2e/middleware-general/test/node-runtime.test.ts
import { registerMiddlewareRuntimeTests } from './middleware-runtime.util.ts'

registerMiddlewareRuntimeTests({
  source: 'test/e2e/middleware-general/test/node-runtime.test.ts',
  i18n: true,
  isNodeMiddleware: true,
})
