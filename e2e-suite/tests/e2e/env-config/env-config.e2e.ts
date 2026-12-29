// Ported from test/e2e/env-config/env-config.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../support/gate.ts'
import { createNextApp, isNextDev } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

test.describe('env-config', { skip: forceGate('!deploy') }, () => {
  const next = createNextApp({
    source: 'test/e2e/env-config/env-config.test.ts',
    setup: {
      env: {
        PROCESS_ENV_KEY: 'processenvironment',
        ENV_FILE_PROCESS_ENV: 'env-cli',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render = async (path: string) => (await fetch(next.url + path)).text()

  const getEnvFromHtml = async (path: string) => {
    const html = await render(path)
    const $ = cheerio.load(html)
    const env = JSON.parse($('p').text())
    env.nextConfigEnv = $('#nextConfigEnv').text()
    env.nextConfigPublicEnv = $('#nextConfigPublicEnv').text()
    env.nextConfigNewPublicEnv = $('#nextConfigNewPublicEnv').text()
    return env
  }

  const checkEnvData = (data: Record<string, string | undefined>, didReload = false) => {
    expect(data.ENV_FILE_KEY).toBe('env')
    expect(data.LOCAL_ENV_FILE_KEY).toBe('localenv')
    expect(data.DEVELOPMENT_ENV_FILE_KEY).toBe(isNextDev ? 'development' : undefined)
    expect(data.LOCAL_DEVELOPMENT_ENV_FILE_KEY).toBe(isNextDev ? 'localdevelopment' : undefined)
    expect(data.TEST_ENV_FILE_KEY).toBe(undefined)
    expect(data.LOCAL_TEST_ENV_FILE_KEY).toBe(undefined)
    expect(data.PRODUCTION_ENV_FILE_KEY).toBe(isNextDev ? undefined : 'production')
    expect(data.LOCAL_PRODUCTION_ENV_FILE_KEY).toBe(isNextDev ? undefined : 'localproduction')
    expect(data.ENV_FILE_EXPANDED).toBe('env')
    expect(data.ENV_FILE_EXPANDED_CONCAT).toBe('hello-env')
    expect(data.ENV_FILE_EXPANDED_ESCAPED).toBe('$ENV_FILE_KEY')
    expect(data.ENV_FILE_KEY_EXCLAMATION).toBe('hello!')
    expect(data.ENV_FILE_EMPTY_FIRST).toBe('$escaped')
    expect(data.ENV_FILE_PROCESS_ENV).toBe('env-cli')

    if (didReload) {
      expect(data.NEW_ENV_KEY).toBe('true')
      expect(data.NEW_ENV_LOCAL_KEY).toBe('hello')
      expect(data.NEW_ENV_DEV_KEY).toBe('from-dev')
      expect(data.NEXT_PUBLIC_HELLO_WORLD).toBe('again')
    }

    expect(data.nextConfigEnv).toBe('hello from next.config.js')
    expect(data.nextConfigPublicEnv).toBe('hello again from next.config.js')
    expect(data.nextConfigNewPublicEnv).toBe('hello set in next.config.js')
  }

  test('should have process environment override .env', async () => {
    const data = await getEnvFromHtml('/')
    expect(data.PROCESS_ENV_KEY).toEqual('processenvironment')
  })

  test('should provide global env to next.config.js', async () => {
    const res = await fetch(next.url + '/hello', { redirect: 'manual' })
    const { pathname } = new URL(res.headers.get('location')!, res.url)
    expect(res.status).toBe(307)
    expect(pathname).toBe('/another')
  })

  test('should inline global values during build', async ({ browser }) => {
    await openPage(browser, next, '/global')
    await expect(browser.locator('#global-value')).toHaveText('another', { timeout: 10_000 })
  })

  test('should provide env for SSG', async () => {
    const data = await getEnvFromHtml('/some-ssg')
    checkEnvData(data)
  })

  test('should provide env correctly for SSR', async () => {
    const data = await getEnvFromHtml('/some-ssp')
    checkEnvData(data)
  })

  test('should provide env correctly for API routes', async () => {
    const data = JSON.parse(await render('/api/all'))
    checkEnvData(data)
  })

  test('should load env from .env', async ({ browser }) => {
    const data = await getEnvFromHtml('/')
    expect(data.ENV_FILE_KEY).toEqual('env')
    expect(data.ENV_FILE_DEVELOPMENT_OVERRIDE_TEST).toEqual(isNextDev ? 'development' : 'env')
    expect(data.ENV_FILE_DEVELOPMENT_LOCAL_OVERRIDEOVERRIDE_TEST).toEqual(
      isNextDev ? 'localdevelopment' : 'env'
    )
    expect(data.ENV_FILE_TEST_OVERRIDE_TEST).toEqual('env')
    expect(data.ENV_FILE_TEST_LOCAL_OVERRIDEOVERRIDE_TEST).toBe('env')
    expect(data.LOCAL_ENV_FILE_KEY).toBe('localenv')
    expect(data.ENV_FILE_PRODUCTION_OVERRIDEOVERRIDE_TEST).toEqual(isNextDev ? 'env' : 'production')
    expect(data.ENV_FILE_PRODUCTION_LOCAL_OVERRIDEOVERRIDE_TEST).toEqual(
      isNextDev ? 'env' : 'localproduction'
    )
    expect(data.NEXT_PUBLIC_EMPTY_ENV_VAR).toEqual('')

    await openPage(browser, next, '/')
    await expect(browser.locator('#nextPublicEmptyEnvVar')).toHaveText('content:', {
      timeout: 10_000,
    })
  })

  if (isNextDev) {
    test.describe('with hot reload', () => {
      test('should have updated runtime values after change', async () => {
        const envContent = await next.call<string>('readFile', '.env')
        const envDevContent = await next.call<string>('readFile', '.env.development')
        const envLocalContent = await next.call<string>('readFile', '.env.local')

        try {
          const initialData = await getEnvFromHtml('/')
          expect(initialData.ENV_FILE_KEY).toBe('env')

          await next.patchFile('.env', envContent + '\nNEW_ENV_KEY=true')
          await next.patchFile('.env.local', envLocalContent + '\nNEW_ENV_LOCAL_KEY=hello')
          await next.patchFile(
            '.env.development',
            envDevContent + '\nNEW_ENV_DEV_KEY=from-dev\nNEXT_PUBLIC_HELLO_WORLD=again'
          )

          await expect(async () => {
            expect(await next.get<string>('cliOutput')).toContain('Reload env:')
          }).toPass({ timeout: 3_000 })

          await expect(async () => {
            const data = await getEnvFromHtml('/')
            expect(data.NEW_ENV_KEY).toBe('true')
            expect(data.NEW_ENV_LOCAL_KEY).toBe('hello')
            expect(data.NEW_ENV_DEV_KEY).toBe('from-dev')
            expect(data.NEXT_PUBLIC_HELLO_WORLD).toBe('again')
          }).toPass({ timeout: 3_000 })

          // Re-verify base env data with didReload=true
          const ssgData = await getEnvFromHtml('/some-ssg')
          checkEnvData(ssgData, true)
          const sspData = await getEnvFromHtml('/some-ssp')
          checkEnvData(sspData, true)
          const apiData = JSON.parse(await render('/api/all'))
          checkEnvData(apiData, true)

          const outputBefore = (await next.get<string>('cliOutput')).length
          await next.patchFile(
            '.env',
            envContent.replace('ENV_FILE_KEY=env', 'ENV_FILE_KEY=env-updated') +
              '\nNEW_ENV_KEY=true'
          )

          await expect(async () => {
            const recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
            expect(recentOutput).toContain('Reload env:')
          }).toPass({ timeout: 3_000 })
          const recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
          expect([...recentOutput.matchAll(/Reload env:/g)].length).toBe(1)
          expect(recentOutput).not.toContain('.env.local')

          await expect(async () => {
            const data = await getEnvFromHtml('/')
            expect(data.ENV_FILE_KEY).toBe('env-updated')
            expect(data.NEW_ENV_KEY).toBe('true')
          }).toPass({ timeout: 3_000 })

          // Now modify .env.local and verify it's detected
          const outputBefore2 = (await next.get<string>('cliOutput')).length
          await next.patchFile(
            '.env.local',
            envLocalContent.replace(
              'ENV_FILE_LOCAL_OVERRIDE_TEST=localenv',
              'ENV_FILE_LOCAL_OVERRIDE_TEST=localenv-updated'
            )
          )

          await expect(async () => {
            const recentOutput2 = (await next.get<string>('cliOutput')).substring(outputBefore2)
            expect(recentOutput2).toContain('Reload env:')
          }).toPass({ timeout: 3_000 })
          expect((await next.get<string>('cliOutput')).substring(outputBefore2)).toContain(
            '.env.local'
          )

          await expect(async () => {
            const data = await getEnvFromHtml('/')
            expect(data.ENV_FILE_KEY).toBe('env-updated')
            expect(data.ENV_FILE_LOCAL_OVERRIDE_TEST).toBe('localenv-updated')
          }).toPass({ timeout: 3_000 })
        } finally {
          await next.patchFile('.env', envContent)
          await next.patchFile('.env.development', envDevContent)
          await next.patchFile('.env.local', envLocalContent)
        }
      })

      test('should trigger HMR correctly when NEXT_PUBLIC_ env is changed', async ({ browser }) => {
        const envContent = await next.call<string>('readFile', '.env')
        const envLocalContent = await next.call<string>('readFile', '.env.local')

        try {
          await openPage(browser, next, '/global')
          await expect(browser.locator('#global-value')).toHaveText('another', { timeout: 10_000 })

          let outputBefore = (await next.get<string>('cliOutput')).length
          await next.patchFile(
            '.env',
            envContent.replace('NEXT_PUBLIC_TEST_DEST=another', 'NEXT_PUBLIC_TEST_DEST=replaced')
          )

          await expect(async () => {
            const recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
            expect(recentOutput).toContain('Reload env:')
          }).toPass({ timeout: 3_000 })
          let recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
          expect([...recentOutput.matchAll(/Reload env:/g)].length).toBe(1)
          expect(recentOutput).not.toContain('.env.local')

          await browser.locator('#global-value').waitFor({ timeout: 10_000 })
          await expect(browser.locator('#global-value')).toHaveText('replaced', { timeout: 3_000 })

          // Override via .env.local
          outputBefore = (await next.get<string>('cliOutput')).length
          await next.patchFile('.env.local', envLocalContent + '\nNEXT_PUBLIC_TEST_DEST=overridden')

          await expect(async () => {
            recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
            expect(recentOutput).toContain('Reload env:')
          }).toPass({ timeout: 3_000 })
          recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
          expect([...recentOutput.matchAll(/Reload env:/g)].length).toBe(1)
          expect(recentOutput).toContain('.env.local')

          await browser.locator('#global-value').waitFor({ timeout: 10_000 })
          await expect(browser.locator('#global-value')).toHaveText('overridden', {
            timeout: 3_000,
          })

          // Restore .env.local
          outputBefore = (await next.get<string>('cliOutput')).length
          await next.patchFile('.env.local', envLocalContent)

          await expect(async () => {
            recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
            expect(recentOutput).toContain('Reload env:')
          }).toPass({ timeout: 3_000 })
          recentOutput = (await next.get<string>('cliOutput')).substring(outputBefore)
          expect([...recentOutput.matchAll(/Reload env:/g)].length).toBe(1)
          expect(recentOutput).toContain('.env.local')

          await browser.locator('#global-value').waitFor({ timeout: 10_000 })
          await expect(browser.locator('#global-value')).toHaveText('replaced', { timeout: 3_000 })

          // Restore .env to original
          const outputBefore2 = (await next.get<string>('cliOutput')).length
          await next.patchFile('.env', envContent)

          await expect(async () => {
            const recentOutput2 = (await next.get<string>('cliOutput')).substring(outputBefore2)
            expect(recentOutput2).toContain('Reload env:')
          }).toPass({ timeout: 3_000 })

          await browser.locator('#global-value').waitFor({ timeout: 5_000 })
          await expect(browser.locator('#global-value')).toHaveText('another', { timeout: 3_000 })
        } finally {
          await next.patchFile('.env', envContent)
          await next.patchFile('.env.local', envLocalContent)
        }
      })
    })
  }
})
