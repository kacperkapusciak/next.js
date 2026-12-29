// Ported from test/e2e/app-dir-export/test/dynamic-missing-gsp.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../../support/gate.ts'
import { isNextDev, isTurbopack } from '../../../../support/next-app.ts'
import { runTests } from './app-dir-export.util.ts'

const source = 'test/e2e/app-dir-export/test/dynamic-missing-gsp.test.ts'

// These cases patch fixture files and manually run local builds.
// @force-gate !deploy
test.describe(
  'app dir - with output export - dynamic missing gsp',
  { skip: forceGate('!deploy') },
  () => {
    test.describe('should error when dynamic route is missing generateStaticParams', () => {
      runTests({
        source,
        dynamicPage: 'undefined',
        generateStaticParamsOpt: 'set noop',
        expectedErrMsg: isNextDev
          ? 'Page "/another/[slug]/page" is missing exported function "generateStaticParams()", which is required with "output: export" config. See more info here: https://nextjs.org/docs/messages/generate-static-params'
          : 'Page "/another/[slug]" is missing "generateStaticParams()" so it cannot be used with "output: export" config. See more info here: https://nextjs.org/docs/messages/generate-static-params',
      })
    })

    test.describe('should error when client component has generateStaticParams', () => {
      const expectedErrMsg = isTurbopack
        ? 'App pages cannot use both "use client" and export function "generateStaticParams()".'
        : 'Page "/another/[slug]/page" cannot use both "use client" and export function "generateStaticParams()".'

      runTests({
        source,
        dynamicPage: 'undefined',
        generateStaticParamsOpt: 'set client',
        expectedErrMsg: expectedErrMsg,
      })
    })

    if (isNextDev) {
      test.describe('should error when dynamic route is set to true', () => {
        runTests({
          source,
          dynamicPage: 'undefined',
          dynamicParams: 'true',
          expectedErrMsg:
            '"dynamicParams: true" cannot be used with "output: export". See more info here: https://nextjs.org/docs/app/building-your-application/deploying/static-exports',
        })
      })
    }
  }
)
