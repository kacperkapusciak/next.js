// Ported from test/e2e/next-image-new/app-dir-image-from-node-modules/app-dir-image-from-node-modules.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('app-dir Image Component from node_modules', () => {
  const next = createNextApp({
    source:
      'test/e2e/next-image-new/app-dir-image-from-node-modules/app-dir-image-from-node-modules.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should apply image config for node_modules', async ({ browser }) => {
    await openPage(browser, next, '/')
    const image = browser.locator('#image-from-node-modules')
    await expect(image).toHaveAttribute('src', /i\.imgur\.com/)
    await expect(image).toHaveAttribute('srcset', /1234/)
  })

  test.describe('static image import', () => {
    const render$ = async (path: string) =>
      cheerio.load(await (await fetch(next.url + path)).text())

    async function expectServedImage(src: string) {
      const res = await fetch(new URL(src, next.url))
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')!).toMatch(/^image\//)
    }

    test('should import an image from node_modules as StaticImageData in a server component', async () => {
      const $ = await render$('/static-import')

      const dependency = JSON.parse($('#server-dependency').text())
      expect(dependency).toEqual({
        type: 'object',
        src: expect.stringMatching(/\/marker\.[^/]*\.png(\?dpl=.*)?$/),
        width: 400,
        height: 400,
      })
      expect($('#server-dependency-src').text()).toBe(dependency.src)
      await expectServedImage(dependency.src)

      expect($('#server-dependency-image').attr('width')).toBe('400')
      expect($('#server-dependency-image').attr('height')).toBe('400')
    })

    test('should import a project image as StaticImageData in a server component', async () => {
      const $ = await render$('/static-import/local')

      const local = JSON.parse($('#server-local').text())
      expect(local).toEqual({
        type: 'object',
        src: expect.stringMatching(/\/local\.[^/]*\.png(\?dpl=.*)?$/),
        width: 160,
        height: 394,
      })
      await expectServedImage(local.src)

      expect($('#server-local-image').attr('width')).toBe('160')
      expect($('#server-local-image').attr('height')).toBe('394')
    })

    test('should import an image from node_modules as StaticImageData in a client component', async ({
      browser,
    }) => {
      await openPage(browser, next, '/static-import')

      let dependency: { src: string } | undefined
      await expect(async () => {
        dependency = JSON.parse((await browser.locator('#client-dependency').textContent())!)
        expect(dependency).toEqual({
          type: 'object',
          src: expect.stringMatching(/\/marker\.[^/]*\.png(\?dpl=.*)?$/),
          width: 400,
          height: 400,
        })
      }).toPass({ timeout: 3_000 })
      await expectServedImage(dependency!.src)

      const image = browser.locator('#client-dependency-image')
      await expect(image).toHaveAttribute('width', '400')
      await expect(image).toHaveAttribute('height', '400')
    })
  })
})
