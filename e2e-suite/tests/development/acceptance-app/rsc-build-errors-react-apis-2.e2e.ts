// Ported from test/development/acceptance-app/rsc-build-errors-react-apis-2.test.ts
import { test } from '@e2e-dev/web'
import { registerInvalidReactApiTests, runRscBuildErrorsTests } from './rsc-build-errors.util.ts'

const invalidReactServerApis = ['useLayoutEffect', 'useReducer', 'useRef', 'useState']

runRscBuildErrorsTests(
  'test/development/acceptance-app/rsc-build-errors-react-apis-2.test.ts',
  (next) => {
    registerInvalidReactApiTests(next, 'react', invalidReactServerApis)
  }
)
