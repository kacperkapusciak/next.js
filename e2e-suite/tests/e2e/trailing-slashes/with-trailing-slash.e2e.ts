// Ported from test/e2e/trailing-slashes/with-trailing-slash.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import {
  testShouldRedirect,
  testLinkShouldRewriteTo,
  testShouldResolve,
  testExternalLinkShouldRewriteTo,
} from './shared-tests.util.ts'

test.describe('Trailing slashes with trailingSlash: true', () => {
  const next = createNextApp({
    source: 'test/e2e/trailing-slashes/with-trailing-slash.test.ts',
    setup: {
      nextConfig: {
        trailingSlash: true,
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  testShouldRedirect(next, [
    ['/about', '/about/'],
    ['/catch-all/hello/world', '/catch-all/hello/world/'],
    ['/catch-all/hello.world/', '/catch-all/hello.world'],
  ])

  testShouldResolve(next, [
    // visited url, expected page, expected router path
    ['/', '/index.js', '/'],
    ['/about/', '/about.js', '/about'],
    ['/catch-all/hello/world/', '/catch-all/[...slug].js', '/catch-all/[...slug]'],
    ['/about/?hello=world', '/about.js', '/about'],
  ])

  testLinkShouldRewriteTo(next, [
    ['/linker?href=/', '/'],
    ['/linker?href=/about', '/about/'],
    ['/linker?href=/about/', '/about/'],
    ['/linker?href=/about?hello=world', '/about/?hello=world'],
    ['/linker?href=/about/?hello=world', '/about/?hello=world'],
    ['/linker?href=/catch-all/hello/', '/catch-all/hello/'],
    ['/linker?href=/catch-all/hello.world/', '/catch-all/hello.world'],
  ])

  testExternalLinkShouldRewriteTo(next, [
    [`/external-linker?href=${encodeURI('https://nextjs.org')}`, 'https://nextjs.org'],
    [`/external-linker?href=${encodeURI('https://nextjs.org/')}`, 'https://nextjs.org/'],
  ])

  // only prod builds have a manifest
  test(
    'should have a trailing redirect in the routesmanifest',
    { skip: process.env.NEXT_TEST_MODE !== 'start' && 'only prod builds have a manifest' },
    async () => {
      const manifest = await next.call('readJSON', '.next/routes-manifest.json')
      expect(manifest).toEqual(
        expect.objectContaining({
          redirects: expect.arrayContaining([
            expect.objectContaining({
              source: '/:file((?!\\.well-known(?:/.*)?)(?:[^/]+/)*[^/]+\\.\\w+)/',
              destination: '/:file',
              statusCode: 308,
            }),
            expect.objectContaining({
              source: '/:notfile((?!\\.well-known(?:/.*)?)(?:[^/]+/)*[^/\\.]+)',
              destination: '/:notfile/',
              statusCode: 308,
            }),
          ]),
        })
      )
    }
  )
})
