// Ported from test/development/gssp-notfound/index.test.ts
// Sandbox: fresh
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { setTimeout } from 'node:timers/promises'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('getServerSideProps returns notFound: true', () => {
  const next = createNextApp({
    source: 'test/development/gssp-notfound/index.test.ts',
    setup: {
      files: {
        'pages/index.js': `
      const Home = () => null
      export default Home
      
      export function getServerSideProps() {
        console.log("gssp called")
        return { notFound: true }
      }
      `,
      },
      dependencies: {},
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not poll indefinitely', async ({ browser }) => {
    await openPage(browser, next, '/')
    await setTimeout(3000)
    const logOccurrences = (await next.get<string>('cliOutput')).split('gssp called').length - 1
    expect(logOccurrences).toBe(1)
  })
})
