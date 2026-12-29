// Ported from test/e2e/middleware-custom-matchers/test/index.test.ts
import { registerMiddlewareCustomMatchers } from './middleware-custom-matchers.util.ts'

registerMiddlewareCustomMatchers({
  source: 'test/e2e/middleware-custom-matchers/test/index.test.ts',
  isNodeMiddleware: false,
})
