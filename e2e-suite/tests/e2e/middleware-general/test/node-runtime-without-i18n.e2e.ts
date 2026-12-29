// Ported from test/e2e/middleware-general/test/node-runtime-without-i18n.test.ts
import { registerMiddlewareRuntimeTests } from './middleware-runtime.util.ts'

registerMiddlewareRuntimeTests({
  source: 'test/e2e/middleware-general/test/node-runtime-without-i18n.test.ts',
  i18n: false,
  isNodeMiddleware: true,
})
