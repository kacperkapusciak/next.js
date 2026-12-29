// Ported from test/e2e/middleware-redirects/test/index.test.ts
import { registerMiddlewareRedirects } from './middleware-redirects.util.ts'

registerMiddlewareRedirects({
  source: 'test/e2e/middleware-redirects/test/index.test.ts',
  isNodeMiddleware: false,
})
