// Ported from test/development/basic/hmr/full-reload-yes-base-path-yes-asset-prefix.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { runFullReloadHmrTest } from './run-full-reload-hmr-test.util.ts'

const nextConfig = { basePath: '/docs', assetPrefix: '/asset-prefix' }

test.describe(`HMR - Full Reload, nextConfig: ${JSON.stringify(nextConfig)}`, () => {
  runFullReloadHmrTest({
    source: 'test/development/basic/hmr/full-reload-yes-base-path-yes-asset-prefix.test.ts',
    nextConfig,
  })
})
