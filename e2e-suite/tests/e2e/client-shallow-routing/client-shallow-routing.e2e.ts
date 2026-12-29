// Ported from test/e2e/client-shallow-routing/client-shallow-routing.test.ts
import { test, type Browser } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'

interface Props {
  params: { slug: string }
  random: number
}

async function readProps(browser: Browser): Promise<Props> {
  return JSON.parse((await browser.locator('#props').textContent()) ?? '')
}

test.describe('Client Shallow Routing', () => {
  const next = createNextApp({
    source: 'test/e2e/client-shallow-routing/client-shallow-routing.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('should not shallowly navigate back in history when current page was not shallow', async ({
    browser,
  }) => {
    await openPage(browser, next, '/first')

    const props = await readProps(browser)
    expect(props.params).toEqual({ slug: 'first' })

    await browser.locator('#add-query-shallow').click()
    await expect.poll(() => readProps(browser), { timeout: 3000 }).toEqual(props)

    await browser.locator('#remove-query-shallow').click()
    await expect.poll(() => readProps(browser), { timeout: 3000 }).toEqual(props)

    await browser.locator('#to-another').click()
    await expect(browser.locator('#props')).toHaveText(/another/, { timeout: 3000 })

    const props4 = await readProps(browser)
    expect(props4.params).toEqual({ slug: 'another' })
    expect(props4.random).not.toBe(props.random)

    await browser.back()
    await expect(async () => {
      const props5 = await readProps(browser)
      expect(props5.params).toEqual({ slug: 'first' })
      expect(props5.random).not.toBe(props4.random)
    }).toPass({ timeout: 3000 })
  })

  test('should not shallowly navigate forwards in history when current page was not shallow', async ({
    browser,
  }) => {
    await openPage(browser, next, '/first')

    const props = await readProps(browser)
    expect(props.params).toEqual({ slug: 'first' })

    await browser.locator('#add-query-shallow').click()
    await expect.poll(() => readProps(browser), { timeout: 3000 }).toEqual(props)

    await browser.locator('#to-another').click()
    await expect(browser.locator('#props')).toHaveText(/another/, { timeout: 3000 })

    const props3 = await readProps(browser)
    expect(props3.params).toEqual({ slug: 'another' })
    expect(props3.random).not.toBe(props.random)

    await browser.back()
    await expect(browser.locator('#props')).toHaveText(/first/, { timeout: 3000 })

    const props4 = await readProps(browser)
    expect(props4.params).toEqual({ slug: 'first' })
    expect(props4.random).not.toBe(props3.random)

    await browser.forward()
    await expect(browser.locator('#props')).toHaveText(/another/, { timeout: 3000 })

    const props5 = await readProps(browser)
    expect(props5.params).toEqual({ slug: 'another' })
    expect(props5.random).not.toBe(props4.random)
  })
})
