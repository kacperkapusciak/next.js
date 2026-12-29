// Ported from test/development/acceptance-app/dynamic-metadata-error.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { createSandbox } from '../../../support/overlay.ts'

test.describe('dynamic metadata error', () => {
  const next = createNextApp({
    source: 'test/development/acceptance-app/dynamic-metadata-error.test.ts',
    setup: {
      files: fileRef('fixtures/default-template'),
      skipStart: true,
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should error when id is missing in generateImageMetadata', async ({ browser }) => {
    const iconFilePath = 'app/metadata-base/unset/icon.tsx'
    const contentMissingIdProperty = `
    import { ImageResponse } from 'next/og'
    export async function generateImageMetadata() {
      return [
        {
          contentType: 'image/png',
          size: { width: 48, height: 48 },
          // id: 100,
        },
        {
          contentType: 'image/png',
          size: { width: 48, height: 48 },
          id: 101,
        },
      ]
    }
  
    export default function icon() {
      return new ImageResponse(<div>icon</div>)
    }
    `
    await using _sandbox = await createSandbox(
      browser,
      next,
      new Map([[iconFilePath, contentMissingIdProperty]]),
      '/metadata-base/unset/icon/100'
    )

    await expect
      .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
      .toContain(`id property is required for every item returned from generateImageMetadata`)
  })

  test('should error when id is missing in generateSitemaps', async ({ browser }) => {
    const sitemapFilePath = 'app/metadata-base/unset/sitemap.tsx'
    const contentMissingIdProperty = `
    import { MetadataRoute } from 'next'
  
    export async function generateSitemaps() {
      return [
        { },
      ]
    }
  
    export default function sitemap({ id }): MetadataRoute.Sitemap {
      return [
        {
          url: 'https://example.com/',
          lastModified: '2021-01-01',
        },
      ]
    }`

    await using _sandbox = await createSandbox(
      browser,
      next,
      new Map([[sitemapFilePath, contentMissingIdProperty]]),
      '/metadata-base/unset/sitemap/100.xml'
    )

    await expect
      .poll(() => next.get<string>('cliOutput'), { timeout: 3_000 })
      .toContain(`id property is required for every item returned from generateSitemaps`)
  })

  test('should error if the default export of dynamic image is missing', async ({ browser }) => {
    const ogImageFilePath = 'app/opengraph-image.tsx'
    const ogImageFileContentWithoutDefaultExport = `
    // Missing default export
    export function generateImageMetadata() { return [{ id: 'og' }] }
    `

    await using _sandbox = await createSandbox(
      browser,
      next,
      new Map([[ogImageFilePath, ogImageFileContentWithoutDefaultExport]]),
      '/opengraph-image/og'
    )
    await expect(async () => {
      expect(await next.get<string>('cliOutput')).toContain(ogImageFilePath)
      expect(await next.get<string>('cliOutput')).toContain(
        'Export a default function that returns an image.'
      )
    }).toPass({ timeout: 3_000 })
  })
})
