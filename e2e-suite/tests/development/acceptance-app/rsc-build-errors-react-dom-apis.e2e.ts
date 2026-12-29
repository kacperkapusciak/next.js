// Ported from test/development/acceptance-app/rsc-build-errors-react-dom-apis.test.ts
import { test } from '@e2e-dev/web'
import { registerInvalidReactApiTests, runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

const invalidReactDomServerApis = [
  'flushSync',
  'unstable_batchedUpdates',
  'useFormStatus',
  'useFormState',
]

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-react-dom-apis.test.ts',
  (next) => {
    registerInvalidReactApiTests(next, 'react-dom', invalidReactDomServerApis)
  }
)
