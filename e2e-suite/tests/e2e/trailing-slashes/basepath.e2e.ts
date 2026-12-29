// Ported from test/e2e/trailing-slashes/basepath.test.ts
import { test } from '@e2e-dev/web'
import { createNextApp } from '../../../support/next-app.ts'
import { testShouldRedirect, testLinkShouldRewriteTo } from './shared-tests.util.ts'

// we don't need to exhaustively test this, just do some basic sanity checks
// for use in combination with basePath
test.describe('Trailing slashes with basePath, trailingSlash: true', () => {
  const next = createNextApp({
    source: 'test/e2e/trailing-slashes/basepath.test.ts',
    setup: {
      nextConfig: {
        trailingSlash: true,
        basePath: '/docs',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  testShouldRedirect(next, [
    ['/docs/about', '/docs/about/'],
    ['/docs', '/docs/'],
    ['/docs/catch-all/hello/world', '/docs/catch-all/hello/world/'],
    ['/docs/catch-all/hello.world/', '/docs/catch-all/hello.world'],
  ])

  testLinkShouldRewriteTo(next, [
    ['/docs/linker?href=/about', '/docs/about/'],
    ['/docs/linker?href=/', '/docs/'],
  ])
})
