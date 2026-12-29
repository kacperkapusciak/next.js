// Ported from test/e2e/app-dir-export/test/dynamic-missing-gsp-params.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { runTests } from './app-dir-export.util.ts'

const source = 'test/e2e/app-dir-export/test/dynamic-missing-gsp-params.test.ts'

// These cases patch fixture files and manually run local builds.
// @force-gate !deploy
test.describe(
  'app dir - with output export - dynamic missing gsp',
  { skip: forceGate('!deploy') },
  () => {
    test.describe('should error when generateStaticParams returns incomplete params', () => {
      runTests({
        source,
        dynamicPage: 'undefined',
        generateStaticParamsOpt: 'set wrong param',
        expectedErrMsg:
          'Page "/another/[slug]" returned incomplete params from "generateStaticParams()". With "output: export", every params object must include all dynamic route parameters. Missing: "slug". See more info here: https://nextjs.org/docs/messages/generate-static-params',
      })
    })

    test.describe('should error when one of the generated params is incomplete', () => {
      runTests({
        source,
        dynamicPage: 'undefined',
        generateStaticParamsOpt: 'set mixed params',
        expectedErrMsg:
          'Page "/another/[slug]" returned incomplete params from "generateStaticParams()". With "output: export", every params object must include all dynamic route parameters. Missing: "slug". See more info here: https://nextjs.org/docs/messages/generate-static-params',
      })
    })
  }
)
