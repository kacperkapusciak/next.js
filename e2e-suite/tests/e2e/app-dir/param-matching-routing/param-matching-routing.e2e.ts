// Ported from test/e2e/app-dir/param-matching-routing/param-matching-routing.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { forceGate } from '../../../../support/gate.ts'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'
import { createRouterAct, type RouterAct } from '../../../../support/router-act.ts'

// The legacy Vercel builder does not support these parameter-matching outputs.
test.describe('param-matching-routing', { skip: forceGate('!deploy || adapter') }, () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/param-matching-routing/param-matching-routing.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  async function render(pathname: string, params: string) {
    const res = await fetch(next.url + pathname)
    expect(res.status).toBe(200)
    const $ = cheerio.load(await res.text())
    expect($('#params').text()).toBe(params)
    expect($('#root-not-found, #nested-not-found').length).toBe(0)
    return $('#generation').text()
  }

  const revalidate = (body: { pathname: string; type?: string }) =>
    fetch(next.url + '/revalidate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })

  test.each([
    ['/en/catalog/t1/items/b1', 'en/t1/b1'],
    ['/es/catalog/t1/items/b1', 'es/t1/b1'],
    ['/en/catalog/t1/items/novel-bottom', 'en/t1/novel-bottom'],
    ['/en/catalog/novel-top/items/novel-bottom', 'en/novel-top/novel-bottom'],
    ['/es/catalog/novel-top/items/novel-bottom', 'es/novel-top/novel-bottom'],
    ['/en/on-demand/novel-top/items/novel-bottom', 'en/novel-top/novel-bottom'],
    ['/es/on-demand/other-top/items/other-bottom', 'es/other-top/other-bottom'],
    ['/en/dynamic/t1/first', 'en/t1/first'],
    ['/en/dynamic/t1/second', 'en/t1/second'],
    ['/es/dynamic/new-top/anything', 'es/new-top/anything'],
    ['/en/docs/getting-started/install', 'en/getting-started/install'],
    // Server params currently expose URI-encoded values, as also asserted by
    // prerender-encoding. Matching configuration must not change that contract.
    ['/es/docs/space%20here/install', 'es/space%20here/install'],
    ['/es/docs/space%20here/100%25', 'es/space%20here/100%25'],
    ['/open/docs/space%20here/install', 'space%20here/install'],
    ['/open/docs/space%20here/100%25', 'space%20here/100%25'],
  ])('serves an admitted path through its real handler: %s', async (pathname, params) => {
    await render(pathname, params)
    await render(pathname, params)
  })

  test('keeps simultaneous requests to different closed prefixes isolated', async () => {
    await Promise.all([
      render('/en/on-demand/concurrent/items/one', 'en/concurrent/one'),
      render('/es/on-demand/concurrent/items/one', 'es/concurrent/one'),
      render('/en/on-demand/concurrent/items/two', 'en/concurrent/two'),
    ])
  })

  test.describe('resolved matching paths', () => {
    test.each([
      ['/en/closed/hello%20world', 'en/hello%20world'],
      ['/en/closed/100%25', 'en/100%25'],
      ['/en/closed/literal%2520value', 'en/literal%2520value'],
      ['/en/closed/alias', 'en/known'],
      ['/en/closed/encoded-alias', 'en/hello%20world'],
      ['/en/closed/percent-alias', 'en/100%25'],
      ['/fr/catalog/alias/items/rewritten-bottom', 'en/novel-top/rewritten-bottom'],
    ])('admits an allowed resolved path: %s', async (pathname, params) => {
      await render(pathname, params)
    })

    test.each([
      '/en/closed/not%20generated',
      // Decoding twice would turn this different value into "hello world".
      '/en/closed/hello%2520world',
      '/en/closed/missing-alias',
      '/en/catalog/blocked-alias/items/rewritten-bottom',
    ])('rejects an unlisted resolved path: %s', async (pathname) => {
      const res = await fetch(next.url + pathname)
      expect(res.status).toBe(404)
      const $ = cheerio.load(await res.text())
      expect($('#root-not-found').text()).toBe('Route not found')
      expect($('#closed-page, #catalog-page').length).toBe(0)
    })
  })

  test.each([
    '/fr/catalog/t1/items/b1',
    '/fr/catalog/new-top/items/new-bottom',
    '/fr/on-demand/new-top/items/new-bottom',
    '/fr/dynamic/new-top/anything',
    '/fr/docs/getting-started/install',
    '/en/closed/unlisted',
    '/en/catalog/t1/wrong-static-segment/b1',
  ])('rejects %s without rendering the matched page or its nested 404', async (pathname) => {
    const res = await fetch(next.url + pathname, { redirect: 'manual' })
    expect(res.status).toBe(404)
    const $ = cheerio.load(await res.text())
    expect($('#root-not-found').text()).toBe('Route not found')
    expect(
      $('#language-layout, #catalog-page, #closed-page, #docs-page, #nested-not-found').length
    ).toBe(0)
  })

  test.each(['catalog', 'on-demand'])(
    'admits only the closed prefix for %s RSC and route discovery requests',
    async (route) => {
      for (const headers of [
        { RSC: '1' },
        {
          RSC: '1',
          'Next-Router-Prefetch': '1',
          'Next-Router-Segment-Prefetch': '/_tree',
        },
      ] as Record<string, string>[]) {
        const admitted = await fetch(`${next.url}/en/${route}/rsc-top/items/rsc-bottom`, {
          headers,
        })
        expect(admitted.status).toBe(200)
        expect(admitted.headers.get('content-type')).toContain('text/x-component')
        await admitted.text()
        const rejected = await fetch(`${next.url}/fr/${route}/rsc-top/items/rsc-bottom`, {
          headers,
        })
        expect(rejected.status).toBe(404)
        await rejected.text()
      }
    }
  )

  test(
    'handles an expected matcher miss without a cache-generation invariant error',
    { skip: forceGate('start') },
    async () => {
      const outputStart = (await next.get<string>('cliOutput')).length
      const res = await fetch(next.url + '/fr/catalog/missing/items/missing')
      await res.text()
      expect(res.status).toBe(404)
      expect((await next.get<string>('cliOutput')).slice(outputStart)).not.toMatch(
        /invariant:|Error:/i
      )
    }
  )

  test.describe('revalidation', { skip: forceGate('prod') }, () => {
    test.each([
      ['/en/closed/known', 'en/known'],
      ['/es/catalog/t1/items/b1', 'es/t1/b1'],
      [
        '/en/catalog/revalidation-top/items/revalidation-bottom',
        'en/revalidation-top/revalidation-bottom',
      ],
      [
        '/es/on-demand/revalidation-top/items/revalidation-bottom',
        'es/revalidation-top/revalidation-bottom',
      ],
    ])(
      'revalidates a seeded or runtime-generated output without changing route admission: %s',
      async (pathname, params) => {
        const before = await render(pathname, params)
        expect(before).not.toBe('')
        expect(await render(pathname, params)).toBe(before)
        const res = await revalidate({ pathname })
        expect(res.status).toBe(200)
        await expect(async () => {
          expect(await render(pathname, params)).not.toBe(before)
        }).toPass({ timeout: 3_000 })
        const rejected = await fetch(next.url + '/fr/closed/known')
        expect(rejected.status).toBe(404)
        await rejected.text()
      }
    )

    test('regenerates a shared dynamic-tail shell without capturing a request value', async () => {
      const first = '/en/dynamic/revalidation-top/first'
      const second = '/en/dynamic/revalidation-top/second'

      const isDeploy = process.env.NEXT_TEST_MODE === 'deploy'
      const deploymentStabilizationTimeout = 10_000
      // Vercel may treat a new or just-regenerated shell as already stale,
      // replacing it on the next visits before its cache entry stabilizes.
      // This deploy-only allowance retries both suffixes together before and
      // after invalidation. It is separate from the cache-key/capture contract:
      // every attempt still verifies distinct params and a shared shell, and
      // this does not claim that cold-cache deduplication or freshness is fixed.
      async function readStableDeploymentGeneration(previousGeneration?: string) {
        let result: { error: unknown } | { generation: string } | undefined
        await expect(async () => {
          let firstGeneration: string
          let secondGeneration: string
          try {
            firstGeneration = await render(first, 'en/revalidation-top/first')
            secondGeneration = await render(second, 'en/revalidation-top/second')
          } catch (error) {
            // Admission and param-isolation failures are never retryable.
            // Return them through the retry, then rethrow immediately below.
            result = { error }
            return
          }
          expect(firstGeneration).not.toBe('')
          expect(secondGeneration).toBe(firstGeneration)
          if (previousGeneration !== undefined) {
            expect(firstGeneration).not.toBe(previousGeneration)
          }
          result = { generation: firstGeneration }
        }).toPass({ timeout: deploymentStabilizationTimeout })
        if ('error' in result!) {
          throw result.error
        }
        return result!.generation
      }

      let before: string
      if (isDeploy) {
        before = await readStableDeploymentGeneration()
      } else {
        before = await render(first, 'en/revalidation-top/first')
        expect(before).not.toBe('')
        expect(await render(second, 'en/revalidation-top/second')).toBe(before)
      }

      // Invalidate the route pattern: the cached shell is shared by all values
      // of the never-prerendered bottom parameter, not keyed by either request.
      const response = await revalidate({
        pathname: '/[lang]/dynamic/[top]/[bottom]',
        type: 'page',
      })
      expect(response.status).toBe(200)

      if (isDeploy) {
        await readStableDeploymentGeneration(before)
      } else {
        let after = ''
        await expect(async () => {
          const generation = await render(first, 'en/revalidation-top/first')
          expect(generation).not.toBe(before)
          after = generation
        }).toPass({ timeout: 3_000 })
        expect(await render(second, 'en/revalidation-top/second')).toBe(after)
      }
      expect((await fetch(next.url + '/fr/dynamic/revalidation-top/first')).status).toBe(404)
    })

    test.each(['/en/closed/unlisted', '/fr/on-demand/revalidation-top/items/one'])(
      'does not admit an invalidated, unlisted URL: %s',
      async (pathname) => {
        expect((await fetch(next.url + pathname)).status).toBe(404)
        const response = await revalidate({ pathname })
        expect(response.status).toBe(200)
        expect((await fetch(next.url + pathname)).status).toBe(404)
      }
    )
  })

  test.describe('client route discovery', { skip: forceGate('prefetching') }, () => {
    test.each([
      ['/en/catalog/nav-top/items/nav-bottom', 'en/nav-top/nav-bottom'],
      ['/es/on-demand/nav-top/items/nav-bottom', 'es/nav-top/nav-bottom'],
    ])(
      'does not poison an admitted open suffix after prefetching a 404: %s',
      async (pathname, params, { browser }) => {
        let allow404Act!: RouterAct
        let admittedAct!: RouterAct
        await openPage(browser, next, '/', {
          beforePageLoad(page) {
            allow404Act = createRouterAct(page, {
              allowErrorStatusCodes: [404],
              includeAppShellRequests: true,
            })
            admittedAct = createRouterAct(page, {
              includeAppShellRequests: true,
            })
          },
        })
        await allow404Act(async () => {
          await browser
            .locator('input[data-link-accordion="/fr/catalog/nav-top/items/nav-bottom"]')
            .click()
        })
        // The adapter may return the same full RSC payload for both the tree
        // and page prefetches. Require prefetching without coupling this setup
        // to how that payload is partitioned across transport requests.
        await admittedAct(async () => {
          await browser.locator(`input[data-link-accordion="${pathname}"]`).click()
        })
        // The page can still have dynamic work after prefetch. Verify its final UI,
        // rather than requiring a particular number of navigation requests.
        await browser.locator(`a[href="${pathname}"]`).click()
        const paramsText = browser.locator('#params').first()
        await paramsText.waitFor({ timeout: 5_000 })
        await expect(paramsText).toHaveText(params)
        await browser.reload()
        await paramsText.waitFor({ timeout: 5_000 })
        await expect(paramsText).toHaveText(params)
      }
    )

    test('does not reuse an admitted prefix when navigation must be a routing 404', async ({
      browser,
    }) => {
      let act!: RouterAct
      await openPage(browser, next, '/', {
        beforePageLoad(page) {
          act = createRouterAct(page, {
            includeAppShellRequests: true,
          })
        },
      })
      // Require the admitted prefetch, but leave its tree/page response
      // partitioning to the deployment adapter.
      await act(async () => {
        await browser
          .locator('input[data-link-accordion="/en/catalog/nav-top/items/nav-bottom"]')
          .click()
      })
      await browser.locator('#navigate-rejected').click()
      const navigated = browser.locator('#root-not-found, #params, #nested-not-found').first()
      await navigated.waitFor({ timeout: 5_000 })
      const navigationText = await navigated.textContent()
      await browser.reload()
      await expect(browser.locator('#root-not-found')).toHaveText('Route not found')
      expect(navigationText).toBe('Route not found')
    })
  })
})
