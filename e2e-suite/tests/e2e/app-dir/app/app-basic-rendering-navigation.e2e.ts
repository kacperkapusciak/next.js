// Ported from test/e2e/app-dir/app/app-basic-rendering-navigation.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { registerAppDirRenderingTests } from './app-basic.util.ts'

const source = 'test/e2e/app-dir/app/app-basic-rendering-navigation.test.ts'

test.describe('app dir - basic', { skip: forceGate('!deploy') }, () => {
  registerAppDirRenderingTests(source, 'navigation')
})
