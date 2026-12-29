// Ported from test/production/deployment-id-handling/deployment-id-cookie-handling.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { testAssetsWithoutDeploymentId } from './assets.util.ts'

test.describe('deployment-id-handling disabled', () => {
  const deploymentId = Date.now() + ''
  const next = createNextApp({
    source: 'test/production/deployment-id-handling/deployment-id-cookie-handling.test.ts',
    setup: {
      files: fileRef('app'),
      env: {
        COOKIE_SKEW: '1',
        NEXT_DEPLOYMENT_ID: 'thankyounext',
      },
      disableAutoSkewProtection: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should set set-cookie header correctly', async () => {
    const res = await fetch(next.url + '/')
    expect(res.headers.get('set-cookie')).toBe('__vdpl=thankyounext; Path=/; HttpOnly')
  })

  testAssetsWithoutDeploymentId(next, deploymentId)
})
