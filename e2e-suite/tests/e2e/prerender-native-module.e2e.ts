// Ported from test/e2e/prerender-native-module.test.ts
import path from 'node:path'
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../support/next-app.ts'
import { openPage } from '../../support/open.ts'
import { readText } from './element-reads.util.ts'

const isReact18 = process.env.NEXT_TEST_REACT_VERSION?.startsWith('18')

const expectedUsers = [
  { id: 1, first_name: 'john', last_name: 'deux' },
  { id: 2, first_name: 'zeit', last_name: 'geist' },
]

test.describe('prerender native module', () => {
  const next = createNextApp({
    source: 'test/e2e/prerender-native-module.test.ts',
    setup: {
      files: fileRef('prerender-native-module'),
      // `bindings` is a direct dependency rather than one of `native-addon`. The
      // addon resolves it by walking up from the virtual store, and declaring it on
      // the addon would make it a non-registry transitive dependency, which
      // `blockExoticSubdeps` rejects.
      //
      // These use `file:` rather than `link:` so pnpm copies them into the virtual
      // store. A linked package resolves to a path inside the app, which the bundler
      // treats as app code and tries to bundle, and `bindings` contains a `require`
      // it cannot resolve statically.
      dependencies: {
        'native-addon': 'file:native-addon',
        'native-addon-wrapper': 'file:native-addon-wrapper',
        bindings: 'file:bindings',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should render index correctly', async ({ browser }) => {
    await openPage(browser, next, '/')
    expect(await readText(browser, '#index')).toBe('index page')
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      index: true,
    })
  })

  test('should render /blog/first correctly', async ({ browser }) => {
    await openPage(browser, next, '/blog/first')

    expect(await readText(browser, '#blog')).toBe('blog page')
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      params: { slug: 'first' },
      blog: true,
      contextAware: true,
      users: expectedUsers,
    })
  })

  test('should render /blog/second correctly', async ({ browser }) => {
    await openPage(browser, next, '/blog/second')
    await browser.locator('#blog').waitFor({ timeout: 10_000 })

    expect(await readText(browser, '#blog')).toBe('blog page')
    expect(JSON.parse(await readText(browser, '#props'))).toEqual({
      params: { slug: 'second' },
      blog: true,
      contextAware: true,
      users: expectedUsers,
    })
  })

  if (process.env.NEXT_TEST_MODE === 'start') {
    test('should output traces', async () => {
      const checks = [
        {
          page: '/_app',
          tests: [
            /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
            /node_modules\/react\/index\.js/,
            /node_modules\/react\/package\.json/,
            isReact18
              ? /node_modules\/react\/cjs\/react\.production\.min\.js/
              : /node_modules\/react\/cjs\/react\.production\.js/,
          ],
        },
        {
          page: '/blog/[slug]',
          tests: [
            /(webpack-runtime\.js|\[turbopack\]_runtime\.js)/,
            /node_modules\/react\/index\.js/,
            /node_modules\/react\/package\.json/,
            isReact18
              ? /node_modules\/react\/cjs\/react\.production\.min\.js/
              : /node_modules\/react\/cjs\/react\.production\.js/,
            // The addon's JS entry, and the binary it locates through
            // `require('bindings')(...)`.
            /node_modules\/native-addon\/.*?\.js/,
            /node_modules\/native-addon\/.*?\.node/,
            // The pure-JS wrapper layered on top of it.
            /node_modules\/native-addon-wrapper\/.*?\.js/,
            /node_modules\/next/,
            // Reached only by statically evaluating `path.join(process.cwd(), ...)`.
            /\/users\.json/,
          ],
        },
      ]

      for (const check of checks) {
        const contents = await next.call<string>(
          'readFile',
          path.join('.next/server/pages/', check.page + '.js.nft.json')
        )
        const { version, files } = JSON.parse(contents)
        expect(version).toBe(1)

        for (const test of check.tests) {
          expect(files).toEqual(expect.arrayContaining([expect.stringMatching(test)]))
        }
      }
    })
  }
})
