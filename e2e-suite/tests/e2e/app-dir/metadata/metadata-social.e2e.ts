// Ported from test/e2e/app-dir/metadata/metadata-social.test.ts
// Sandbox: webpack
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerMetadataTests } from './metadata.util.ts'

test.describe('app dir - metadata', { skip: forceGate('dev && webpack') }, () => {
  registerMetadataTests('test/e2e/app-dir/metadata/metadata-social.test.ts', 'social')
})
