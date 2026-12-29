import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { livePage } from '../../../support/live-page.ts'
import type { NextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

export const render$ = async (next: NextApp, path: string) =>
  cheerio.load(await (await fetch(next.url + path)).text())

/** The `it.each` that both "disabled" sources repeat. */
export function testAssetsWithoutDeploymentId(next: NextApp, deploymentId: string) {
  for (const urlPath of ['/', '/pages-edge', '/from-app', '/from-app/edge']) {
    test(`should not append dpl query to all assets for ${urlPath}`, async ({ browser }) => {
      const $ = await render$(next, urlPath)

      expect($('#deploymentId').text()).not.toBe(deploymentId)

      const scripts = $('script').toArray()
      expect(scripts.length).toBeGreaterThan(0)

      for (const script of scripts) {
        if (script.attribs.src) {
          expect(script.attribs.src).not.toContain('dpl=' + deploymentId)
        }
      }

      const links = $('link').toArray()
      expect(links.length).toBeGreaterThan(0)

      for (const link of links) {
        if (link.attribs.href) {
          expect(link.attribs.href).not.toContain('dpl=' + deploymentId)
        }
      }

      await openPage(browser, next, urlPath)
      const requests: string[] = []

      livePage().on('request', (req) => {
        requests.push(req.url())
      })

      await browser.locator('#dynamic-import').click()

      await expect.poll(() => requests.length, { timeout: 3_000 }).toBeGreaterThan(0)

      expect(requests.filter((item) => item.includes('dpl=' + deploymentId))).toEqual([])
    })
  }
}
