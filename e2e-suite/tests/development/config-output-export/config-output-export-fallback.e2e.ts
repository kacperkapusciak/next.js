// Ported from test/development/config-output-export/config-output-export-fallback.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { reactDependencies } from '../../../../test/development/config-output-export-test-utils.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

const postsSlug = (fallback: string) =>
  `export default function Post(props) {
        return <h1>Hello from {props.slug}</h1>
       }

       export async function getStaticPaths({ params }) {
         return {
           paths: [
             { params: { slug: 'one' } },
           ],
           fallback: ${fallback},
         }
       }

       export async function getStaticProps({ params }) {
        return {
         props: { slug: params.slug },
        }
       }`

test.describe('config-output-export', () => {
  test.describe('getStaticPaths with fallback true', () => {
    const next = createNextApp({
      source: 'test/development/config-output-export/config-output-export-fallback.test.ts',
      setup: {
        dependencies: reactDependencies,
        overrideFiles: {
          'pages/posts/[slug].js': postsSlug('true'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should error with getStaticPaths and fallback true', async ({ browser }) => {
      await openPage(browser, next, '/posts/one')
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'getStaticPaths with "fallback: true" cannot be used with "output: export".'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'getStaticPaths with "fallback: true" cannot be used with "output: export".'
      )
    })
  })

  test.describe('getStaticPaths with fallback blocking', () => {
    const next = createNextApp({
      source: 'test/development/config-output-export/config-output-export-fallback.test.ts',
      setup: {
        dependencies: reactDependencies,
        overrideFiles: {
          'pages/posts/[slug].js': postsSlug("'blocking'"),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should error with getStaticPaths and fallback blocking', async ({ browser }) => {
      await openPage(browser, next, '/posts/one')
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'getStaticPaths with "fallback: blocking" cannot be used with "output: export".'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'getStaticPaths with "fallback: blocking" cannot be used with "output: export".'
      )
    })
  })

  test.describe('getStaticPaths with fallback false', () => {
    const next = createNextApp({
      source: 'test/development/config-output-export/config-output-export-fallback.test.ts',
      setup: {
        dependencies: reactDependencies,
        overrideFiles: {
          'pages/posts/[slug].js': postsSlug('false'),
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should work with getStaticPaths and fallback false', async ({ browser }) => {
      await openPage(browser, next, '/posts/one')
      await expect(browser.locator('h1').first()).toContainText('Hello from one')
      await overlay(browser).waitForNoRedbox()
    })
  })
})
