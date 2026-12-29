// Ported from test/development/acceptance-app/rsc-build-errors-react-apis-3.test.ts
import { test } from '@e2e-dev/web'
import { registerInvalidReactApiTests, runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

const invalidReactServerApis = [
  'useSyncExternalStore',
  'useTransition',
  'useOptimistic',
  'useActionState',
]

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-react-apis-3.test.ts',
  (next) => {
    registerInvalidReactApiTests(next, 'react', invalidReactServerApis)
  }
)
