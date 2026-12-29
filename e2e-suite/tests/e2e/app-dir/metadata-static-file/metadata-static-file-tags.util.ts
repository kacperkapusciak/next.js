// Ported from test/e2e/app-dir/metadata-static-file/utils.ts
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Browser } from '@e2e-dev/web'

const fixture = path.resolve(
  import.meta.dirname,
  '../../../../../test/e2e/app-dir/metadata-static-file'
)

export const readFixtureBuffer = (relativePath: string) =>
  readFile(path.join(fixture, relativePath))

export const readFixtureText = (relativePath: string) =>
  readFile(path.join(fixture, relativePath), 'utf8')

/** `Buffer.compare()` of a response body and a fixture file: 0 when they are equal. */
export const compareBody = async (response: Response, file: Buffer) =>
  Buffer.compare(Buffer.from(await response.arrayBuffer()), file)

function getMetadataLinks(browser: Browser) {
  return browser.evaluate(() =>
    Array.from(document.querySelectorAll('link'))
      .filter((el) => {
        if (el.href.includes('/_next/static')) {
          return false
        }

        return [
          '/favicon.ico',
          '/manifest.json',
          '/manifest.webmanifest',
          // Below may have suffixes like /icon1.png, /icon2.png, etc.
          // Or has suffixes like /icon-xxxxxx.png, /icon-image-yyyyyy.jpg, etc.
          '/icon',
          '/apple-icon',
          '/opengraph-image',
          '/twitter-image',
        ].some((file) => new URL(el.href, window.location.origin).pathname.includes(file))
      })
      .map((el) => ({
        href: new URL(el.href, window.location.origin).pathname,
        rel: el.rel,
        ...(el.type && { type: el.type }),
      }))
      .sort((a, b) => a.href.localeCompare(b.href))
  )
}

function getMetadataMetas(browser: Browser) {
  return browser.evaluate(() =>
    Array.from(document.querySelectorAll('meta'))
      .filter((meta) => {
        if (!meta.name && !meta.hasAttribute('property')) {
          return false
        }

        const attr = meta.name || meta.getAttribute('property') || ''
        return [
          'og:',
          'twitter:',
          'viewport',
          'description',
          'keywords',
          'robots',
        ].some((prefix) => attr.startsWith(prefix) || attr === prefix.slice(0, -1))
      })
      .map((el): { name?: string; property?: string } => ({
        ...(el.name && { name: el.name }),
        ...(el.hasAttribute('property') && { property: el.getAttribute('property')! }),
      }))
      .sort((a, b) => {
        if (a.name && !b.name) return -1
        if (!a.name && b.name) return 1
        return (a.name || a.property || '').localeCompare(b.name || b.property || '')
      })
      .map((tag) => tag as Record<string, string>)
  )
}

export async function getCommonMetadataHeadTags(browser: Browser) {
  const [links, metas] = await Promise.all([getMetadataLinks(browser), getMetadataMetas(browser)])

  return { links, metas }
}
