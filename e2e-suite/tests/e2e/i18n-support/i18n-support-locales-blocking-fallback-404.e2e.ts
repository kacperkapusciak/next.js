// Ported from test/e2e/i18n-support/i18n-support-locales-blocking-fallback-404.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { runLocaleTests, setupI18nFixture } from './i18n-support.util.ts'

test.describe('i18n Support', { skip: forceGate('dev') }, () => {
  const { ctx, start } = setupI18nFixture(
    'test/e2e/i18n-support/i18n-support-locales-blocking-fallback-404.test.ts'
  )
  test.beforeAll(start)
  runLocaleTests(ctx, 'blocking-fallback-404')
})
