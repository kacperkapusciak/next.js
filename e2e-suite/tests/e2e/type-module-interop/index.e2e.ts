// Ported from test/e2e/type-module-interop/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'

const isNextDeploy = process.env.NEXT_TEST_MODE === 'deploy'

test.describe('Type module interop', () => {
  const next = createNextApp({
    source: 'test/e2e/type-module-interop/index.test.ts',
    setup: {
      files: {
        'pages/index.js': `
        import Link from 'next/link'
        import Head from 'next/head'
        import Script from 'next/script'
        import dynamic from 'next/dynamic'

        const Dynamic = dynamic(() => import('../components/example'))

        export default function Page() {
          return (
            <>
              <Head>
                <title>This page has a title 🤔</title>
                <meta charSet="utf-8" />
                <meta name="viewport" content="initial-scale=1.0, width=device-width" />
              </Head>
              <Script
                strategy="afterInteractive"
                dangerouslySetInnerHTML={{
                  __html: 'console.log("hello world")',
                }}
              />
              <p>hello world</p>
              <Dynamic />
              <Link href="/modules" id="link-to-module">
                link to module
              </Link>
            </>
          )
        } 
        `,
        'pages/modules.jsx': `
        import Link from 'next/link'
        import Image from 'next/image'

        export default function Modules() {
          return (
            <>
              <Link href="/" id="link-to-home">
                link to home
              </Link>
              <Image src="/static/image.png" width="100" height="100" />
            </>
          )
        }
        `,
        'components/example.jsx': `
        export default function Example() {
          return <p>An example components load via next/dynamic</p>
        }
        `,
      },
      dependencies: {},
    },
  })
  test.beforeAll(async () => {
    await next.start()
    // can't modify build output after deploy
    if (!isNextDeploy) {
      const contents = await next.call<string>('readFile', 'package.json')
      const pkg = JSON.parse(contents)
      await next.patchFile(
        'package.json',
        JSON.stringify({
          ...pkg,
          type: 'module',
        })
      )
    }
  })
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  test('should render server-side', async () => {
    const html = await render('/')
    expect(html).toContain('hello world')
    // component load via next/dynamic should rendered on the server side
    expect(html).toContain('An example components load via next/dynamic')
  })

  test('should render client-side', async ({ browser }) => {
    await openPage(browser, next, '/')
    await overlay(browser).waitForNoRedbox()
  })

  test('should render server-side with modules', async () => {
    const html = await render('/modules')
    const $ = cheerio.load(html)
    expect($('#link-to-home').text()).toBe('link to home')
  })

  test('should render client-side with modules', async ({ browser }) => {
    await openPage(browser, next, '/modules')
    await overlay(browser).waitForNoRedbox()
  })
})
