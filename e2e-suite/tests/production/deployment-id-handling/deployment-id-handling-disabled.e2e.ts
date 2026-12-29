// Ported from test/production/deployment-id-handling/deployment-id-handling-disabled.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { render$, testAssetsWithoutDeploymentId } from './assets.util.ts'

test.describe('deployment-id-handling disabled', () => {
  const deploymentId = Date.now() + ''
  const next = createNextApp({
    source: 'test/production/deployment-id-handling/deployment-id-handling-disabled.test.ts',
    setup: {
      files: fileRef('app'),
      disableAutoSkewProtection: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('generates a build ID without a configured callback', async () => {
    const $ = await render$(next, '/')
    const buildId = JSON.parse($('script#__NEXT_DATA__').html()!).buildId
    expect(buildId).toBeTruthy()
    expect(buildId).not.toBe('build-TfctsWXpff2fKS')
  })

  testAssetsWithoutDeploymentId(next, deploymentId)
})
