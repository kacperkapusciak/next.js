import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, type Browser } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp, fileRef } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { overlay } from '../../../support/overlay.ts'
import { retry } from '../../e2e/element-reads.util.ts'

const readHtml = (browser: Browser) =>
  browser.evaluate<string>('document.documentElement.innerHTML')

const tsConfigFile = 'tsconfig.json'
const indexPage = 'pages/index.tsx'

const tsConfigContent = readFileSync(
  path.join(
    import.meta.dirname,
    '../../../../test/development/tsconfig-path-reloading/app/tsconfig.json'
  ),
  'utf8'
)

interface Options {
  source: string
  addAfterStart?: boolean
  testBaseUrl: boolean
}

export function runTests({ source, addAfterStart, testBaseUrl }: Options) {
  const typescriptVersion = testBaseUrl ? '5.9.3' : '6.0.3'

  const next = createNextApp({
    source,
    setup: {
      files: {
        components: fileRef('app/components'),
        pages: fileRef('app/pages'),
        lib: fileRef('app/lib'),
        ...(addAfterStart ? {} : { [tsConfigFile]: tsConfigContent }),
      },
      dependencies: {
        typescript: typescriptVersion,
        '@types/react': 'latest',
        '@types/node': 'latest',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  if (addAfterStart) {
    test.beforeAll(async () => {
      // The dev server can report Ready before writing its default tsconfig.
      // Wait for the completed config so startup can't overwrite the aliases.
      await retry(async () => {
        const config = await next.call<{ compilerOptions?: unknown }>('readJSON', tsConfigFile)
        if (!config.compilerOptions) {
          throw new Error('Waiting for the generated tsconfig compiler options')
        }
      }, 10_000)
      await next.patchFile(tsConfigFile, tsConfigContent)
    })
  }

  test('should load with initial paths config correctly', async () => {
    const html = await (await fetch(next.url + '/')).text()
    const $ = cheerio.load(html)
    expect(html).toContain('first button')
    expect(html).toContain('second button')
    expect($('#first-data').text()).toContain(
      JSON.stringify({
        hello: 'world',
      })
    )
  })

  test('should recover from module not found when paths is updated', async ({ browser }) => {
    const indexContent = await next.call<string>('readFile', indexPage)
    const tsconfigContent = await next.call<string>('readFile', tsConfigFile)
    const parsedTsConfig = JSON.parse(tsconfigContent)

    await openPage(browser, next, '/')

    try {
      const html = await readHtml(browser)
      expect(html).toContain('first button')
      expect(html).toContain('second button')
      expect(html).toContain('id="first-data"')
      expect(html).not.toContain('id="second-data"')

      await next.patchFile(
        indexPage,
        `import {secondData} from "@lib/second-data"\n${indexContent.replace(
          '</p>',
          `</p><p id="second-data">{JSON.stringify(secondData)}</p>`
        )}`
      )

      await overlay(browser).waitForRedbox()
      expect(await overlay(browser).getRedboxSource()).toContain("'@lib/second-data'")

      await next.patchFile(
        tsConfigFile,
        JSON.stringify(
          {
            ...parsedTsConfig,
            compilerOptions: {
              ...parsedTsConfig.compilerOptions,
              paths: {
                ...parsedTsConfig.compilerOptions.paths,
                '@lib/*': ['lib/first-lib/*', 'lib/second-lib/*'],
              },
            },
          },
          null,
          2
        )
      )

      await overlay(browser).waitForNoRedbox()

      const html2 = await readHtml(browser)
      expect(html2).toContain('first button')
      expect(html2).toContain('second button')
      expect(html2).toContain('first-data')
      expect(html2).toContain('second-data')
    } finally {
      await next.patchFile(indexPage, indexContent)
      await next.patchFile(tsConfigFile, tsconfigContent)
      await expect(async () => {
        const html3 = await readHtml(browser)
        expect(html3).toContain('id="first-data"')
        expect(html3).not.toContain('id="second-data"')
      }).toPass({ timeout: 30_000 })
    }
  })

  test('should automatically fast refresh content when path is added without error', async ({
    browser,
  }) => {
    const indexContent = await next.call<string>('readFile', indexPage)
    const tsconfigContent = await next.call<string>('readFile', tsConfigFile)
    const parsedTsConfig = JSON.parse(tsconfigContent)

    await openPage(browser, next, '/')

    try {
      const html = await readHtml(browser)
      expect(html).toContain('first button')
      expect(html).toContain('second button')
      expect(html).toContain('first-data')

      await next.patchFile(
        tsConfigFile,
        JSON.stringify(
          {
            ...parsedTsConfig,
            compilerOptions: {
              ...parsedTsConfig.compilerOptions,
              paths: {
                ...parsedTsConfig.compilerOptions.paths,
                '@myotherbutton': ['components/button-3.tsx'],
              },
            },
          },
          null,
          2
        )
      )
      await next.patchFile(indexPage, indexContent.replace('@mybutton', '@myotherbutton'))

      await overlay(browser).waitForNoRedbox()

      await expect(async () => {
        const html2 = await readHtml(browser)
        expect(html2).toContain('first button')
        expect(html2).not.toContain('second button')
        expect(html2).toContain('third button')
        expect(html2).toContain('first-data')
      }).toPass({ timeout: 30_000 })
    } finally {
      await next.patchFile(indexPage, indexContent)
      await next.patchFile(tsConfigFile, tsconfigContent)
      await expect(async () => {
        const html3 = await readHtml(browser)
        expect(html3).toContain('first button')
        expect(html3).not.toContain('third button')
      }).toPass({ timeout: 30_000 })
    }
  })
}
