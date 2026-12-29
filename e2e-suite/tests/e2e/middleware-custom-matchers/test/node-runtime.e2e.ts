// Ported from test/e2e/middleware-custom-matchers/test/node-runtime.test.ts
import { registerMiddlewareCustomMatchers } from './middleware-custom-matchers.util.ts'

registerMiddlewareCustomMatchers({
  source: 'test/e2e/middleware-custom-matchers/test/node-runtime.test.ts',
  isNodeMiddleware: true,
})
