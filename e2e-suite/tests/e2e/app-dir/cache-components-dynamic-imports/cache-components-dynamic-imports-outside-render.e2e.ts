// Ported from test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports-outside-render.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerBundledAsyncImportTests } from './cache-components-dynamic-imports.util.ts'

const source =
  'test/e2e/app-dir/cache-components-dynamic-imports/cache-components-dynamic-imports-outside-render.test.ts'

test.describe('async imports in cacheComponents', { skip: forceGate('dev') }, () => {
  registerBundledAsyncImportTests(source, 'outside-render')
})
