// Ported from test/development/app-dir/css-modules-composes-hmr/css-modules-composes-hmr.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

// Whether one of the generated class names in `className` is for the local
// class `name`.
function hasClass(className: string, name: string) {
  return className.split(' ').some((generated) => new RegExp(`(^|_)${name}(_|$)`).test(generated))
}

test.describe('css-modules-composes-hmr', () => {
  const next = createNextApp({
    source: 'test/development/app-dir/css-modules-composes-hmr/css-modules-composes-hmr.test.ts',
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  test('updates classes composed from another module when its local composes change', async ({
    browser,
  }) => {
    await openPage(browser, next, '/')

    const title = browser.locator('#title').first()
    const initial = (await title.getAttribute('class'))!
    expect(hasClass(initial, 'title')).toBe(true)
    expect(hasClass(initial, 'shared')).toBe(true)
    expect(hasClass(initial, 'base')).toBe(true)
    expect(hasClass(initial, 'extra')).toBe(false)

    // Only the local `composes` of the composed module changes, not the
    // `composes ... from` references between the modules.
    await next.patchFile(
      'app/composed.module.css',
      (content) => content!.replace('composes: base;', 'composes: base extra;'),
      async () => {
        await expect(async () => {
          const className = (await title.getAttribute('class'))!
          expect(hasClass(className, 'extra')).toBe(true)
          expect(hasClass(className, 'base')).toBe(true)
        }).toPass({ timeout: 3000 })
      }
    )
  })
})
