// Ported from test/e2e/app-dir/app/experimental-compile.test.ts
import { test } from '@e2e-dev/web'
import { isNextDev } from '../../../../support/next-app.ts'
import { runAppDirTests } from './app-basic.util.ts'

const source = 'test/e2e/app-dir/app/experimental-compile.test.ts'

if (!isNextDev && process.env.NEXT_TEST_MODE !== 'deploy') {
  runAppDirTests({ source, experimentalCompile: true }, 'routing')
} else {
  test('should skip', () => {})
}
