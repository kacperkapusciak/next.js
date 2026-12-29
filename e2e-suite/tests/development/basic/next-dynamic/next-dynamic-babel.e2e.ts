// Ported from test/development/basic/next-dynamic/next-dynamic-babel.test.ts
// Sandbox: webpack
import { registerNextDynamic } from './next-dynamic.util.ts'

registerNextDynamic({
  source: 'test/development/basic/next-dynamic/next-dynamic-babel.test.ts',
  babel: true,
})
