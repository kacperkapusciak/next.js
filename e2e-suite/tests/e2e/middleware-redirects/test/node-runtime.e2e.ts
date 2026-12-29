// Ported from test/e2e/middleware-redirects/test/node-runtime.test.ts
import { registerMiddlewareRedirects } from './middleware-redirects.util.ts'

registerMiddlewareRedirects({
  source: 'test/e2e/middleware-redirects/test/node-runtime.test.ts',
  isNodeMiddleware: true,
})
