// Ported from test/development/basic/next-dynamic/next-dynamic-babel-src-dir.test.ts
// Sandbox: webpack
import { registerNextDynamic } from './next-dynamic.util.ts'

registerNextDynamic({
  source: 'test/development/basic/next-dynamic/next-dynamic-babel-src-dir.test.ts',
  babel: true,
  srcDir: true,
})
