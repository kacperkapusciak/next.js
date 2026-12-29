import { readdirSync, readFileSync } from 'node:fs'
import http from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { waitForIdleNetwork } from '../../../../../support/live-page.ts'
import type { NextApp } from '../../../../../support/next-app.ts'
import { openPage } from '../../../../../support/open.ts'
import { innerText } from '../../../../../support/page.ts'

// Does the same evaluation checking for INJECTED for 5 seconds after hydration, triggering every 500ms
async function checkInjected(browser: Browser) {
  const start = Date.now()
  while (Date.now() - start < 5000) {
    const bodyText = await innerText(browser, 'body')
    if (/INJECTED/.test(bodyText)) {
      throw new Error('Vulnerable to XSS attacks')
    }
    await wait(500)
  }
}

export default (next: NextApp) => {
  test.describe('With Security Related Issues', () => {
    test('should handle invalid URL properly', { skip: 'Skipped in the source' }, async () => {
      async function invalidRequest() {
        return new Promise<number | undefined>((resolve, reject) => {
          const request = http.request(
            {
              hostname: `localhost`,
              port: new URL(next.url).port,
              path: `*`,
            },
            (response) => {
              resolve(response.statusCode)
            }
          )
          request.on('error', (err) => reject(err))
          request.end()
        })
      }
      try {
        expect(await invalidRequest()).toBe(400)
        expect(await invalidRequest()).toBe(400)
      } catch (err) {
        expect((err as NodeJS.ErrnoException).code).toBe('ECONNREFUSED')
      }
    })

    test('should only access files inside .next directory', async () => {
      const buildId = await next.get<string>('buildId')

      const pathsToCheck = [
        `/_next/${buildId}/page/../../../info`,
        `/_next/${buildId}/page/../../../info.js`,
        `/_next/${buildId}/page/../../../info.json`,
        `/_next/:buildId/webpack/chunks/../../../info.json`,
        `/_next/:buildId/webpack/../../../info.json`,
        `/_next/../../../info.json`,
        `/static/../../../info.json`,
        `/static/../info.json`,
        `/../../../info.json`,
        `/../../info.json`,
        `/../info.json`,
        `/info.json`,
      ]

      for (const path of pathsToCheck) {
        const res = await fetch(next.url + path)
        const data = await res.text()
        expect(data.includes('cool-version')).toBeFalsy()
        expect([400, 404].includes(res.status)).toBeTruthy()
      }
    })

    test('should not allow accessing files outside .next/static directory', async () => {
      const pathsToCheck = [
        `/_next/static/../server/pages-manifest.json`,
        `/_next/static/../server/build-manifest.json`,
        `/_next/static/../BUILD_ID`,
        `/_next/static/../routes-manifest.json`,
      ]
      for (const path of pathsToCheck) {
        const res = await fetch(next.url + path)
        const text = await res.text()
        try {
          expect(res.status).toBe(404)
          expect(text).toMatch(/This page could not be found/)
        } catch (err) {
          throw new Error(`Path ${path} accessible from the browser`)
        }
      }
    })

    test("should not leak the user's home directory into the build", async () => {
      const readPath = join(next.testDir, `.next/static/`)
      const buildFiles = readdirSync(readPath, { recursive: true, encoding: 'utf8' }).filter((f) =>
        /\.js$/.test(f)
      )

      if (buildFiles.length < 1) {
        throw new Error('Could not locate any build files')
      }

      const homeDir = homedir()
      buildFiles.forEach((buildFile) => {
        const content = readFileSync(join(readPath, buildFile), 'utf8')
        if (content.includes(homeDir)) {
          throw new Error(
            `Found the user's home directory in: ${buildFile}, ${homeDir}\n\n${content}`
          )
        }
        // TODO: this checks the monorepo's path currently, we should check
        // the Next.js apps directory instead once using isolated next
        const checkPathProject = join(import.meta.dirname, ...Array(6).fill('..'), 'test')
        if (
          content.includes(checkPathProject) ||
          (process.platform.match(/win/) &&
            content.includes(checkPathProject.replace(/\\/g, '\\\\')))
        ) {
          throw new Error(
            `Found the project path in: ${buildFile}, ${checkPathProject}\n\n${content}`
          )
        }
      })
    })

    test('should prevent URI based XSS attacks', async ({ browser }) => {
      await openPage(browser, next, '/\',document.body.innerHTML="INJECTED",\'')
      await checkInjected(browser)
    })

    test('should prevent URI based XSS attacks using single quotes', async ({ browser }) => {
      await openPage(browser, next, `/'-(document.body.innerHTML='INJECTED')-'`)
      await checkInjected(browser)
    })

    test('should prevent URI based XSS attacks using double quotes', async ({ browser }) => {
      await openPage(browser, next, `/"-(document.body.innerHTML='INJECTED')-"`)
      await checkInjected(browser)
    })

    test('should prevent URI based XSS attacks using semicolons and double quotes', async ({
      browser,
    }) => {
      await openPage(browser, next, `/;"-(document.body.innerHTML='INJECTED')-"`)
      await checkInjected(browser)
    })

    test('should prevent URI based XSS attacks using semicolons and single quotes', async ({
      browser,
    }) => {
      await openPage(browser, next, `/;'-(document.body.innerHTML='INJECTED')-'`)
      await checkInjected(browser)
    })

    test('should prevent URI based XSS attacks using src', async ({ browser }) => {
      await openPage(browser, next, `/javascript:(document.body.innerHTML='INJECTED')`)
      await checkInjected(browser)
    })

    test('should prevent URI based XSS attacks using querystring', async ({ browser }) => {
      await openPage(browser, next, `/?javascript=(document.body.innerHTML='INJECTED')`)
      await checkInjected(browser)
    })

    test('should prevent URI based XSS attacks using querystring and quotes', async ({
      browser,
    }) => {
      await openPage(browser, next, `/?javascript="(document.body.innerHTML='INJECTED')"`)
      await checkInjected(browser)
    })

    test('should handle encoded value in the pathname correctly \\', async () => {
      const res = await fetch(next.url + '/redirect/me/to-about/' + encodeURI('\\google.com'), {
        redirect: 'manual',
      })

      const { pathname, hostname } = new URL(res.headers.get('location') || '', res.url)
      expect(res.status).toBe(307)
      expect(pathname).toBe(encodeURI('/\\google.com/about'))
      expect(['localhost', '127.0.0.1']).toContain(hostname)
    })

    test('should handle encoded value in the pathname correctly %', async () => {
      const res = await fetch(next.url + '/redirect/me/to-about/%25google.com', {
        redirect: 'manual',
      })

      const { pathname, hostname } = new URL(res.headers.get('location') || '', res.url)
      expect(res.status).toBe(307)
      expect(pathname).toBe('/%25google.com/about')
      expect(['localhost', '127.0.0.1']).toContain(hostname)
    })

    test('should handle encoded value in the query correctly', async () => {
      const res = await fetch(
        next.url +
          '/trailing-redirect/?url=https%3A%2F%2Fgoogle.com%2Fimage%3Fcrop%3Dfocalpoint%26w%3D24&w=1200&q=100',
        { redirect: 'manual' }
      )

      const { pathname, hostname, search } = new URL(res.headers.get('location') || '', res.url)
      expect(res.status).toBe(308)
      expect(pathname).toBe('/trailing-redirect')
      expect(['localhost', '127.0.0.1']).toContain(hostname)
      expect(search).toBe(
        '?url=https%3A%2F%2Fgoogle.com%2Fimage%3Fcrop%3Dfocalpoint%26w%3D24&w=1200&q=100'
      )
    })

    test('should handle encoded value in the pathname correctly /', async () => {
      const res = await fetch(next.url + '/redirect/me/to-about/%2fgoogle.com', {
        redirect: 'manual',
      })

      const { pathname, hostname } = new URL(res.headers.get('location') || '', res.url)
      expect(res.status).toBe(307)
      expect(pathname).toBe('/%2fgoogle.com/about')
      expect(hostname).not.toBe('google.com')
    })

    test('should handle encoded value in the pathname to query correctly (/)', async () => {
      const res = await fetch(next.url + '/redirect-query-test/%2Fgoogle.com', {
        redirect: 'manual',
      })

      const { pathname, hostname, search } = new URL(res.headers.get('location') || '', res.url)
      expect(res.status).toBe(307)
      expect(pathname).toBe('/about')
      expect(search).toBe('?foo=%2Fgoogle.com')
      expect(hostname).not.toBe('google.com')
      expect(hostname).not.toMatch(/google/)
    })

    test('should handle encoded / value for trailing slash correctly', async () => {
      const res = await fetch(next.url + '/%2fexample.com/', { redirect: 'manual' })

      const { pathname, hostname } = new URL(res.headers.get('location') || '', res.url)
      expect(res.status).toBe(308)
      expect(pathname).toBe('/%2fexample.com')
      expect(hostname).not.toBe('example.com')
    })

    test('should not execute script embedded inside svg image, even if dangerouslyAllowSVG=true', async ({
      browser,
    }) => {
      await openPage(browser, next, '/svg-image')
      await browser.evaluate(`document.getElementById("img").scrollIntoView()`)
      await expect(browser.locator('#img')).toHaveAttribute('src', /_next\/image\?.*xss\.svg/)
      await expect(browser.locator('#msg')).toHaveText('safe')
      await browser.evaluate(`document.getElementById("btn").click()`)
      await waitForIdleNetwork()
      await expect(browser.locator('#msg')).toHaveText('safe')
    })
  })
}
