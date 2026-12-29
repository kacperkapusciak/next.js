// Ported from test/e2e/app-dir/webpack-loader-misc/webpack-loader-misc.test.ts
import { test } from '@e2e-dev/web'
import cheerio from 'cheerio'
import { expect } from 'e2e'
import { createNextApp } from '../../../../support/next-app.ts'
import { openPage } from '../../../../support/open.ts'

test.describe('webpack-loader-misc', () => {
  const next = createNextApp({
    source: 'test/e2e/app-dir/webpack-loader-misc/webpack-loader-misc.test.ts',
    setup: {
      dependencies: {
        'schema-utils': 'file:./application-schema-utils',
      },
    },
  })
  test.beforeAll(() => next.start())
  test.afterAll(() => next.stop())

  const render$ = async (path: string) =>
    cheerio.load(await (await fetch(next.url + path)).text())

  test('exposes the server compilation target and mode to loaders', async () => {
    const $ = await render$('/')
    expect($('#server-target').text()).toBe('"node"')
    expect($('#mode').text()).toBe(next.isNextDev ? 'development' : 'production')
  })

  test('exposes the browser compilation target to loaders', async ({ browser }) => {
    await openPage(browser, next, '/')
    await expect(browser.locator('#client-target')).toHaveText('"web"')
  })

  test.describe('getOptions', () => {
    let report: any
    test.beforeAll(async () => {
      const $ = await render$('/get-options')
      report = JSON.parse($('#report').text())
    })

    test('returns the active options object through method, detached, and async calls', () => {
      expect(report.object).toEqual({ value: 'object', count: 2 })
      expect(report.sameObject).toBe(true)
      expect(report.asyncSameObject).toBe(true)
    })

    test('defaults absent options to an empty object', () => {
      expect(report.missing).toEqual({ value: {} })
      expect(report.null).toEqual({ value: {} })
    })

    test('parses JSON object options and rejects malformed JSON', () => {
      expect(report.json).toEqual({ value: { value: 'json', count: 3 } })
      expect(report.malformedJson.error.name).toBe('Error')
      expect(report.malformedJson.error.message).toContain('Cannot parse string options:')
    })

    test.each([
      ['compact', '', ''],
      ['empty', '\n', '  '],
      ['spacedEmpty', '', ''],
      ['spaces', '\n', '  '],
      ['tabs', '\r\n', '\t'],
      ['blankLines', '\n\n', '    '],
    ])('preserves formatting metadata for %s JSON options', (name, newline, indent) => {
      expect(report.jsonFormatting[name]).toEqual([
        {
          key: 'newline',
          value: newline,
          enumerable: true,
          writable: true,
          configurable: true,
        },
        {
          key: 'indent',
          value: indent,
          enumerable: true,
          writable: true,
          configurable: true,
        },
      ])
    })

    test('does not add formatting symbols to nested JSON values', () => {
      expect(report.nestedFormatting).toEqual([])
    })

    test('does not add formatting symbols to object or query options', () => {
      expect(report.objectFormatting).toEqual([])
      expect(report.queryFormatting).toEqual([])
    })

    test('parses query options without coercion or a key limit', () => {
      expect(report.emptyString).toEqual({ value: {} })
      expect(report.emptyQueryHasNullPrototype).toBe(true)
      expect(report.query).toEqual({
        value: {
          value: 'query value',
          tag: ['one', 'two'],
          flag: '',
          encoded: '#?',
          unicode: '✓',
          ['__proto__']: 'safe',
        },
      })
      expect(report.manyKeys).toEqual({ count: 1005, last: '1004' })
    })

    test.each<[string, RegExp]>([
      ['missingRequired', /options misses the property 'value'/],
      ['wrongType', /options\.count should be an? integer/],
      ['minimum', /options\.count should be >= 1/],
      ['additionalProperty', /options has an unknown property 'extra'/],
    ])('validates %s using the schema title', (key, diagnostic) => {
      expect(report[key].error.name).toBe('ValidationError')
      expect(report[key].error.message).toContain(
        'Fixture Loader has been initialized using an options object'
      )
      expect(report[key].error.message).toMatch(diagnostic)
    })

    test('uses the default diagnostic name for a single-word title', () => {
      expect(report.genericTitle.error.name).toBe('ValidationError')
      expect(report.genericTitle.error.message).toContain(
        'Loader has been initialized using an options object'
      )
    })

    test('uses the schema title data path and resolves schema references', () => {
      expect(report.customDataPath.error.message).toContain(
        "configuration misses the property 'value'"
      )
      expect(report.referencedSchema).toEqual({
        value: { value: 'reference', count: 4 },
      })
    })

    test('does not validate when no schema was supplied', () => {
      expect(report.noSchema).toEqual({ value: { count: 'not validated' } })
      expect(report.scalar).toEqual({ value: false })
      expect(report.array).toEqual({ value: [1, 2] })
    })

    test('uses the framework validator instead of the application version', () => {
      expect(report.applicationValidator).toBe('application')
      expect(report.object.value).toBe('object')
    })
  })
})
