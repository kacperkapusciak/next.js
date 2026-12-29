// Ported from test/development/config-output-export/config-output-export-page-data.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { reactDependencies } from '../../../../test/development/config-output-export-test-utils.ts'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

const blogIsr = `export default function Blog({ posts }) {
        return posts.map(p => (<div key={p}>{p}</div>))
       }

       export async function getStaticProps() {
        return {
         props: { posts: ["my isr post"] },
         revalidate: 10,
        }
       }`

const blogGspRevalidateFalse = `export default function Blog({ posts }) {
        return posts.map(p => (<div key={p}>{p}</div>))
       }

       export async function getStaticProps() {
        return {
         props: { posts: ["my gsp post"] },
         revalidate: false,
        }
       }`

const blogGspNoRevalidate = `export default function Blog({ posts }) {
        return posts.map(p => (<div key={p}>{p}</div>))
       }

       export async function getStaticProps() {
        return {
         props: { posts: ["my gsp post"] },
        }
       }`

const blogGssp = `export default function Blog({ posts }) {
        return posts.map(p => (<div key={p}>{p}</div>))
       }

       export async function getServerSideProps() {
         return {
           props: { posts: ["my ssr post"] },
         }
       }`

test.describe('config-output-export', () => {
  test.describe('getStaticProps with revalidate 10 (ISR)', () => {
    const next = createNextApp({
      source: 'test/development/config-output-export/config-output-export-page-data.test.ts',
      setup: {
        dependencies: reactDependencies,
        overrideFiles: {
          'pages/blog.js': blogIsr,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should error with getStaticProps and revalidate 10 seconds (ISR)', async ({
      browser,
    }) => {
      await openPage(browser, next, '/blog')
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'ISR cannot be used with "output: export".'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'ISR cannot be used with "output: export".'
      )
    })
  })

  test.describe('getStaticProps with revalidate false', () => {
    const next = createNextApp({
      source: 'test/development/config-output-export/config-output-export-page-data.test.ts',
      setup: {
        dependencies: reactDependencies,
        overrideFiles: {
          'pages/blog.js': blogGspRevalidateFalse,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should work with getStaticProps and revalidate false', async ({ browser }) => {
      await openPage(browser, next, '/blog')
      await overlay(browser).waitForNoRedbox()
    })
  })

  test.describe('getStaticProps without revalidate', () => {
    const next = createNextApp({
      source: 'test/development/config-output-export/config-output-export-page-data.test.ts',
      setup: {
        dependencies: reactDependencies,
        overrideFiles: {
          'pages/blog.js': blogGspNoRevalidate,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should work with getStaticProps and without revalidate', async ({ browser }) => {
      await openPage(browser, next, '/blog')
      await overlay(browser).waitForNoRedbox()
    })
  })

  test.describe('getServerSideProps', () => {
    const next = createNextApp({
      source: 'test/development/config-output-export/config-output-export-page-data.test.ts',
      setup: {
        dependencies: reactDependencies,
        overrideFiles: {
          'pages/blog.js': blogGssp,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should error with getServerSideProps without fallback', async ({ browser }) => {
      await openPage(browser, next, '/blog')
      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxHeader()).toContain(
        'getServerSideProps cannot be used with "output: export".'
      )
      expect(await next.get<string>('cliOutput')).toContain(
        'getServerSideProps cannot be used with "output: export".'
      )
    })
  })
})
