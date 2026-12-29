// Ported from test/e2e/i18n-support/i18n-support.test.ts
// Sandbox: fresh
import fs from 'node:fs'
import { join } from 'node:path'
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { isNextDev } from '../../../support/next-app.ts'
import { loadRepoHelper } from '../../../support/overlay.ts'
import {
  locales,
  nonDomainLocales,
  runRoutingTests,
  setupI18nFixture,
} from './i18n-support.util.ts'

const { fetchViaHTTP } = await loadRepoHelper<
  typeof import('../../../../test/lib/next-test-utils.ts')
>('test/lib/next-test-utils.ts')

// TODO(deploy-test-completion): Re-enable this suite in deploy mode.
// It likely expects a local build failure instead of a successful deployment.
test.describe('i18n Support', { skip: forceGate('!deploy') }, () => {
  const { next, ctx, start } = setupI18nFixture('test/e2e/i18n-support/i18n-support.test.ts')
  let origConfigContent: string

  test.beforeAll(async () => {
    origConfigContent = await next.call<string>('readFile', 'next.config.js')
    await start()
  })

  runRoutingTests(ctx)

  if (!isNextDev) {
    test('should have pre-rendered /500 correctly', async () => {
      for (const locale of locales) {
        const content = fs.readFileSync(
          join(next.testDir, '.next/server/pages/', locale, '500.html'),
          'utf8'
        )
        expect(content).toContain('500')
        expect(content).toMatch(/Internal Server Error/i)
      }
    })

    test('should have locale-prefixed pages-manifest entries for default 500', async () => {
      const manifest = JSON.parse(
        fs.readFileSync(join(next.testDir, '.next/server/pages-manifest.json'), 'utf8')
      )
      for (const locale of locales) {
        expect(manifest[`/${locale}/500`]).toBe(`pages/${locale}/500.html`)
      }
    })

    test('should not have non-locale-prefixed HTML files for auto-static pages', async () => {
      const pagesDir = join(next.testDir, '.next/server/pages')
      // auto-export is a non-SSG auto-static page; only locale-prefixed
      // variants should exist in server/pages/ (e.g. en-US/auto-export.html).
      // A bare auto-export.html would be an orphan that can interfere with routing.
      expect(fs.existsSync(join(pagesDir, 'auto-export.html'))).toBe(false)
      for (const locale of locales) {
        expect(fs.existsSync(join(pagesDir, locale, 'auto-export.html'))).toBe(true)
      }
    })
  }

  test.describe('with localeDetection disabled', () => {
    if (!isNextDev) {
      test.beforeAll(async () => {
        await next.call('stop')
        await next.patchFile('next.config.js', (content) =>
          content!.replace('// localeDetection', 'localeDetection')
        )
        await next.call('start')
      })

      test.afterAll(async () => {
        await next.call('stop')
        await next.patchFile('next.config.js', origConfigContent)
        await next.call('start')
      })

      test('should have localeDetection in routes-manifest', async () => {
        const routesManifest = JSON.parse(
          await next.call<string>('readFile', '.next/routes-manifest.json')
        )

        expect(routesManifest.i18n).toEqual({
          localeDetection: false,
          locales: [
            'en-US',
            'nl-NL',
            'nl-BE',
            'nl',
            'fr-BE',
            'fr',
            'en',
            'go',
            'go-BE',
            'do',
            'do-BE',
          ],
          defaultLocale: 'en-US',
          domains: [
            {
              http: true,
              domain: 'example.do',
              defaultLocale: 'do',
              locales: ['do-BE'],
            },
            {
              domain: 'example.com',
              defaultLocale: 'go',
              locales: ['go-BE'],
            },
          ],
        })
      })

      test('should not detect locale from accept-language', async () => {
        const res = await fetchViaHTTP(
          ctx.appPort,
          '/',
          {},
          {
            redirect: 'manual',
            headers: {
              'accept-language': 'fr',
            },
          }
        )

        expect(res.status).toBe(200)
        const $ = cheerio.load(await res.text())
        expect($('html').attr('lang')).toBe('en-US')
        expect($('#router-locale').text()).toBe('en-US')
        expect(JSON.parse($('#router-locales').text())).toEqual(locales)
        expect($('#router-pathname').text()).toBe('/')
        expect($('#router-as-path').text()).toBe('/')
      })

      test('should ignore the invalid accept-language header', async () => {
        await next.patchFile('next.config.js', (content) =>
          content!.replace('localeDetection: false', 'localeDetection: true')
        )
        await next.call('stop')
        await next.call('start')

        const res = await fetchViaHTTP(
          ctx.appPort,
          '/',
          {},
          {
            headers: {
              'accept-language': 'ldfir;',
            },
          }
        )

        expect(res.status).toBe(200)
        const $ = cheerio.load(await res.text())
        expect($('html').attr('lang')).toBe('en-US')
        expect($('#router-locale').text()).toBe('en-US')
        expect(JSON.parse($('#router-locales').text())).toEqual(locales)
        expect($('#router-pathname').text()).toBe('/')
        expect($('#router-as-path').text()).toBe('/')
      })

      test('should set locale from detected path', async () => {
        for (const locale of nonDomainLocales) {
          const res = await fetchViaHTTP(
            ctx.appPort,
            `/${locale}`,
            {},
            {
              redirect: 'manual',
              headers: {
                'accept-language': 'en-US,en;q=0.9',
              },
            }
          )

          expect(res.status).toBe(200)
          const $ = cheerio.load(await res.text())
          expect($('html').attr('lang')).toBe(locale)
          expect($('#router-locale').text()).toBe(locale)
          expect(JSON.parse($('#router-locales').text())).toEqual(locales)
          expect($('#router-pathname').text()).toBe('/')
          expect($('#router-as-path').text()).toBe('/')
        }
      })
    }
  })

  if (!isNextDev) {
    test.describe('error configs', () => {
      test('should show proper error for duplicate defaultLocales', async () => {
        await next.call('stop')
        const origContent = await next.call<string>('readFile', 'next.config.js')
        await next.patchFile(
          'next.config.js',
          `
      module.exports = {
        i18n: {
          locales: ['en', 'fr', 'nl'],
          defaultLocale: 'en',
          domains: [
            {
              domain: 'example.com',
              defaultLocale: 'en'
            },
            {
              domain: 'fr.example.com',
              defaultLocale: 'fr',
            },
            {
              domain: 'french.example.com',
              defaultLocale: 'fr',
            }
          ]
        }
      }
    `
        )

        const { exitCode } = await next.call<{ exitCode: number }>('build')
        expect(exitCode).toBe(1)
        expect(await next.get<string>('cliOutput')).toContain(
          'Both fr.example.com and french.example.com configured the defaultLocale fr but only one can'
        )
        await next.patchFile('next.config.js', origContent)
      })

      test('should show proper error for duplicate locales', async () => {
        const origContent = await next.call<string>('readFile', 'next.config.js')
        await next.patchFile(
          'next.config.js',
          `
      module.exports = {
        i18n: {
          locales: ['en', 'fr', 'nl', 'eN', 'fr'],
          defaultLocale: 'en',
        }
      }
    `
        )

        const { exitCode } = await next.call<{ exitCode: number }>('build')
        expect(exitCode).toBe(1)
        expect(await next.get<string>('cliOutput')).toContain(
          'Specified i18n.locales contains the following duplicate locales:'
        )
        expect(await next.get<string>('cliOutput')).toContain(`eN, fr`)
        await next.patchFile('next.config.js', origContent)
      })

      test('should show proper error for invalid locale domain', async () => {
        const origContent = await next.call<string>('readFile', 'next.config.js')
        await next.patchFile(
          'next.config.js',
          `
      module.exports = {
        i18n: {
          locales: ['en', 'fr', 'nl', 'eN', 'fr'],
          domains: [
            {
              domain: 'hello:3000',
              defaultLocale: 'en',
            }
          ],
          defaultLocale: 'en',
        }
      }
    `
        )

        const { exitCode } = await next.call<{ exitCode: number }>('build')
        expect(exitCode).toBe(1)
        expect(await next.get<string>('cliOutput')).toContain(
          `i18n domain: "hello:3000" is invalid it should be a valid domain without protocol (https://) or port (:3000) e.g. example.vercel.sh`
        )
        await next.patchFile('next.config.js', origContent)
      })
    })
  }
})
