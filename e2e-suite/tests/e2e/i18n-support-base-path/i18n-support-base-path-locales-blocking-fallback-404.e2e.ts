// Ported from test/e2e/i18n-support-base-path/i18n-support-base-path-locales-blocking-fallback-404.test.ts
import { test } from '@e2e-dev/web'
import { forceGate } from '../../../support/gate.ts'
import { setupI18nBasePathFixture } from './i18n-base-path-fixture.util.ts'
import { runLocaleTests } from '../i18n-support/i18n-support.util.ts'

test.describe('i18n Support basePath', { skip: forceGate('dev') }, () => {
  const { ctx, start } = setupI18nBasePathFixture(
    'test/e2e/i18n-support-base-path/i18n-support-base-path-locales-blocking-fallback-404.test.ts'
  )
  test.beforeAll(start)

  runLocaleTests(ctx, 'blocking-fallback-404')
})
