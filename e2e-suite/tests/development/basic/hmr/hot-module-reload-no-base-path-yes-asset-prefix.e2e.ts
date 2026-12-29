// Ported from test/development/basic/hmr/hot-module-reload-no-base-path-yes-asset-prefix.test.ts
import { test } from '@e2e-dev/web'
import { runHotModuleReloadHmrTest } from './run-hot-module-reload-hmr-test.util.ts'

const nextConfig = { basePath: '', assetPrefix: '/asset-prefix' }

test.describe(`HMR - Hot Module Reload, nextConfig: ${JSON.stringify(nextConfig)}`, () => {
  runHotModuleReloadHmrTest({
    source: 'test/development/basic/hmr/hot-module-reload-no-base-path-yes-asset-prefix.test.ts',
    nextConfig,
  })
})
