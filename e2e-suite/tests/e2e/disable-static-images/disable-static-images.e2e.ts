// Ported from test/e2e/disable-static-images/disable-static-images.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe(
  'images.disableStaticImages',
  { skip: process.env.IS_TURBOPACK_TEST ? false : 'the source runs only under Turbopack' },
  () => {
    const next = createNextApp({
      source: 'test/e2e/disable-static-images/disable-static-images.test.ts',
      setup: {
        nextConfig: { images: { disableStaticImages: true } },
        files: {
          'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>',
          'pages/index.js': `
          import { useEffect, useState } from 'react'
          import image from '../icon.svg'

          export function getServerSideProps() {
            return { props: { serverImage: image } }
          }

          export default function Page({ serverImage }) {
            const [clientImage, setClientImage] = useState(null)
            useEffect(() => setClientImage(image), [])
            return (
              <>
                <pre id="server">{JSON.stringify(serverImage)}</pre>
                {clientImage !== null && (
                  <pre id="client">{JSON.stringify(clientImage)}</pre>
                )}
              </>
            )
          }
        `,
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('imports an image as a URL on the server and in the browser', async ({ browser }) => {
      await openPage(browser, next, '/')
      const serverImage = JSON.parse((await browser.locator('#server').textContent())!)
      const clientImage = JSON.parse((await browser.locator('#client').textContent())!)

      expect(serverImage).toMatch(
        /\/_next\/static\/(?:immutable\/)?media\/[^?]*\.svg(?:\?dpl=[^&]+)?$/
      )
      expect(clientImage).toBe(serverImage)
    })
  }
)
