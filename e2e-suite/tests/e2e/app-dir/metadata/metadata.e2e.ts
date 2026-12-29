// Ported from test/e2e/app-dir/metadata/metadata.test.ts
import { test } from '@e2e-dev/web'
import { registerMetadataTests } from './metadata.util.ts'

test.describe('app dir - metadata', () => {
  registerMetadataTests('test/e2e/app-dir/metadata/metadata.test.ts')
})
