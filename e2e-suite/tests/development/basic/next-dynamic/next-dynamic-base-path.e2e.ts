// Ported from test/development/basic/next-dynamic/next-dynamic-base-path.test.ts
// Sandbox: webpack
import { registerNextDynamic } from './next-dynamic.util.ts'

registerNextDynamic({
  source: 'test/development/basic/next-dynamic/next-dynamic-base-path.test.ts',
  basePath: '/docs',
})
