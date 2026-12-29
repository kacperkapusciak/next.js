// Ported from test/development/basic/hmr/basic-no-base-path-yes-asset-prefix.test.ts
import { test } from '@e2e-dev/web'
import { runBasicHmrTest } from './run-basic-hmr-test.util.ts'

const nextConfig = { basePath: '', assetPrefix: '/asset-prefix' }

test.describe(`HMR - basic, nextConfig: ${JSON.stringify(nextConfig)}`, () => {
  runBasicHmrTest({
    source: 'test/development/basic/hmr/basic-no-base-path-yes-asset-prefix.test.ts',
    nextConfig,
  })
})
