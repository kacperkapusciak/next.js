// Ported from test/e2e/app-dir/app-esm-js/index.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, isTurbopack } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { expectInlineSnapshot } from '../../../../support/overlay.ts'

test.describe('app-dir - esm js extension', () => {
  const next = createNextApp({ source: 'test/e2e/app-dir/app-esm-js/index.test.ts' })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (pathname: string) =>
    cheerio.load(await (await fetch(next.url + pathname)).text())

  test('should be able to render nextjs api in app router', async () => {
    const $ = await render$('/app')

    async function validateDomNodes(selector: string) {
      expect($(`${selector} .img`).prop('tagName')).toBe('IMG')
      expect($(`${selector} .link`).prop('tagName')).toBe('A')
      expect($(`${selector} .typeof-getImageProps`).text()).toContain('function')
    }

    await validateDomNodes('#with-ext')
    await validateDomNodes('#without-ext')

    expect($('head link[href="/test-ext.js"]').length).toBe(1)
    expect($('head link[href="/test.js"]').length).toBe(1)
  })

  // Each entry records which module a `next/*` entrypoint resolved to in a given
  // layer, so a change in aliasing or in what an entry exports shows up as a
  // diff rather than a silent pass. `default` is the `import x from` binding,
  // `namespace-default` the namespace's `default`, `absent-markers` any expected
  // export the entry is missing, and `missing-from-cjs` any named export the
  // CommonJS form lacks.
  async function getApiExportShapes(pathname: string, layer?: string) {
    const $ = await render$(pathname)
    const selector = layer ? `[data-layer="${layer}"]` : '[data-api]'

    const entries = $(selector)
      .map((_index, element) => ({
        name: $(element).attr('data-api'),
        shape: $(element).attr('data-shape'),
      }))
      .get()

    expect(entries.length).toBeGreaterThan(0)

    return Object.fromEntries(entries.map(({ name, shape }) => [name, shape]))
  }

  test('should not expose client-only navigation hooks in the react-server layer', async () => {
    const $ = await render$('/app/api-exports')
    const leaked = $('[data-leaked-client-navigation]')

    expect(leaked.length).toBe(1)
    // `next/navigation` must resolve to `navigation.react-server` here, which
    // omits the client hooks entirely.
    expect(leaked.attr('data-leaked-client-navigation')).toBe('')
  })

  test('should preserve Pages Router API exports for ESM and CommonJS imports', async () => {
    const shapes = await getApiExportShapes('/api-exports')

    if (isTurbopack) {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "app": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "cache": "default namespace-default",
         "client": "default namespace-default",
         "compat/router": "default namespace-default",
         "constants": "default namespace-default",
         "document": "default namespace-default default-callable",
         "dynamic": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "error": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "form": "default namespace-default cjs-is-own-default",
         "head": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "image": "default namespace-default",
         "legacy/image": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "link": "default namespace-default cjs-is-own-default",
         "navigation": "default namespace-default",
         "offline": "default namespace-default",
         "og": "default namespace-default",
         "script": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "server": "default namespace-default",
         "web-vitals": "default namespace-default",
       }
      `
      )
    } else {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "app": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "cache": "default",
         "client": "",
         "compat/router": "",
         "constants": "",
         "document": "default namespace-default default-callable",
         "dynamic": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "error": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "form": "default namespace-default cjs-is-own-default",
         "head": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "image": "default namespace-default",
         "legacy/image": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "link": "default namespace-default cjs-is-own-default",
         "navigation": "",
         "offline": "",
         "og": "",
         "script": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "server": "",
         "web-vitals": "",
       }
      `
      )
    }
  })

  test('should preserve react-server layer API exports for ESM and CommonJS imports', async () => {
    const shapes = await getApiExportShapes('/app/api-exports', 'react-server')

    if (isTurbopack) {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "cache": "default namespace-default",
         "constants": "default namespace-default",
         "dynamic": "default namespace-default default-callable cjs-callable cjs-is-own-default absent-markers:noSSR",
         "error": "",
         "form": "default namespace-default default-callable",
         "head": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "headers": "namespace-default",
         "image": "default namespace-default default-callable",
         "legacy/image": "default namespace-default default-callable",
         "link": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "navigation": "",
         "og": "default namespace-default",
         "script": "default namespace-default default-callable absent-markers:handleClientScriptLoad,initScriptLoader",
         "server": "default namespace-default",
       }
      `
      )
    } else {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "cache": "default",
         "constants": "",
         "dynamic": "default namespace-default default-callable absent-markers:noSSR",
         "error": "",
         "form": "default namespace-default default-callable",
         "head": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "headers": "",
         "image": "default namespace-default default-callable",
         "legacy/image": "default namespace-default default-callable",
         "link": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "navigation": "",
         "og": "",
         "script": "default namespace-default default-callable absent-markers:handleClientScriptLoad,initScriptLoader",
         "server": "",
       }
      `
      )
    }
  })

  test('should preserve client layer API exports for ESM and CommonJS imports', async () => {
    const shapes = await getApiExportShapes('/app/api-exports', 'client')

    if (isTurbopack) {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "cache": "default namespace-default",
         "client": "default namespace-default",
         "compat/router": "default namespace-default",
         "error": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "navigation": "default namespace-default",
         "offline": "default namespace-default",
         "web-vitals": "default namespace-default",
       }
      `
      )
    } else {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "cache": "default",
         "client": "",
         "compat/router": "",
         "error": "default namespace-default default-callable",
         "navigation": "",
         "offline": "",
         "web-vitals": "",
       }
      `
      )
    }
  })

  test('should preserve browser API exports for ESM and CommonJS imports', async ({ browser }) => {
    await openPage(browser, next, '/app/api-exports')
    const shapes = await browser.evaluate(() =>
      Object.fromEntries(
        Array.from(document.querySelectorAll('[data-layer="client"]'), (element) => [
          element.getAttribute('data-api'),
          element.getAttribute('data-shape'),
        ])
      )
    )

    if (isTurbopack) {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "cache": "default namespace-default",
         "client": "default namespace-default",
         "compat/router": "default namespace-default",
         "error": "default namespace-default default-callable cjs-callable cjs-is-own-default",
         "navigation": "default namespace-default",
         "offline": "default namespace-default",
         "web-vitals": "default namespace-default",
       }
      `
      )
    } else {
      await expectInlineSnapshot(
        shapes,
        `
       {
         "cache": "default",
         "client": "",
         "compat/router": "",
         "error": "default namespace-default default-callable",
         "navigation": "",
         "offline": "",
         "web-vitals": "",
       }
      `
      )
    }
  })

  test('should be able to use nextjs api in pages router', async () => {
    const $ = await render$('/pages')

    expect($('meta[name="head-value-1"]').attr('content')).toBe('with-ext')
    expect($('meta[name="head-value-2"]').attr('content')).toBe('without-ext')
    expect($('.root').text()).toContain('pages')
  })

  test('should support next/og image', async () => {
    const res = await fetch(next.url + '/opengraph-image')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/png')
  })
})
