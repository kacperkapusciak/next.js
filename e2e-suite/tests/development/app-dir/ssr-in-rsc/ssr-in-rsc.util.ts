import { test } from '@e2e-dev/web'
import { createNextApp, fileRef } from '../../../../support/next-app.ts'

export const isReact18 = parseInt(process.env.NEXT_TEST_REACT_VERSION || '', 10) === 18

/** The source's `setupSsrInRsc()`. */
export function setupSsrInRsc(source: string) {
  const dependencies =
    process.env.NEXT_TEST_MODE === 'deploy'
      ? // `link` is incompatible with the npm version used when this test is deployed
        { 'internal-pkg': 'file:./internal-pkg' }
      : { 'internal-pkg': 'link:./internal-pkg' }
  const next = createNextApp({
    source,
    setup: {
      files: {
        app: fileRef('app'),
        'internal-pkg': fileRef('internal-pkg'),
        'next.config.js': fileRef('next.config.js'),
      },
      dependencies,
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  let isStarted = false
  test.beforeEach(async () => {
    // FIXME: next-custom-transforms RSC errors are not cleared during dev server livetime so we have to restart
    if (isStarted) {
      await next.call('stop')
    }
    await next.call('start')
    isStarted = true
  })

  return next
}
