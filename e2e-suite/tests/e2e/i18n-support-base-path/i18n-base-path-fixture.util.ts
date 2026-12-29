import http from 'node:http'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import { createNextApp, fileRef, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import type { I18nContext } from '../i18n-support/i18n-support.util.ts'

const { findPort } = await loadRepoHelper<typeof import('../../../../test/lib/next-test-utils.ts')>(
  'test/lib/next-test-utils.ts'
)

/** `setupI18nBasePathFixture()` in test/e2e/i18n-support-base-path/test-utils.ts. */
export function setupI18nBasePathFixture(source: string) {
  const next = createNextApp({
    source,
    setup: {
      files: {
        'next.config.js': fileRef('next.config.js'),
        pages: fileRef('pages'),
        public: fileRef('public'),
      },
      skipStart: true,
    },
  })

  let buildId = 'development'

  const ctx: I18nContext = {
    basePath: '/docs',
    isDev: isNextDev,
    get appDir() {
      return next.testDir
    },
    get appPort() {
      return new URL(next.url).port
    },
    get buildId() {
      return buildId
    },
    get buildPagesDir() {
      return join(next.testDir, '.next/server/pages')
    },
    open: (browser, pathname) => openPage(browser, next, pathname),
  }

  let externalServer: http.Server | undefined

  test.beforeAll(async () => {
    await next.start()

    const externalPort = await findPort()
    const server = http.createServer((req, res) => {
      res.statusCode = 200
      res.end(JSON.stringify({ url: req.url, external: true }))
    })
    externalServer = server
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(externalPort, resolve)
    })

    await next.patchFile('next.config.js', (content) =>
      content!.replace(/__EXTERNAL_PORT__/g, String(externalPort))
    )
  })

  test.afterAll(async () => {
    externalServer?.close()
    await next.stop()
  })

  async function start() {
    await next.call('start')
    if (!isNextDev) {
      buildId = (await next.call<string>('readFile', '.next/BUILD_ID')).trim()
    }
  }

  return { next, ctx, start }
}
