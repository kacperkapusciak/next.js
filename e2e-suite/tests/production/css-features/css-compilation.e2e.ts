// Ported from test/production/css-features/css-compilation.test.ts
import { test } from '@e2e-dev/web'
import { expect } from 'e2e'
import { createNextApp, fileRef, isTurbopack } from '../../../support/next-app.ts'
import { openPage } from '../../../support/open.ts'
import { expectInlineSnapshot } from '../../../support/overlay.ts'
import { computedCss } from '../../../support/page.ts'
import { cssFixturesNextConfigBase, fetchText, render$ } from './css-features.util.ts'

const source = 'test/production/css-features/css-compilation.test.ts'

test.describe('CSS Support', () => {
  test.describe('CSS Compilation and Prefixing', () => {
    test.describe('without lightningcss', () => {
      const useLightningcss = false
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/compilation-and-prefixing'),
          nextConfig: {
            ...cssFixturesNextConfigBase,
            experimental: {
              useLightningcss: false,
            },
          },
          packageJson: {
            browserslist: ['chrome 60'],
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test(`should've compiled and prefixed`, async () => {
        const $ = await render$(next, '/')

        const cssSheet = $('link[rel="stylesheet"]')
        expect(cssSheet.length).toBe(1)

        const stylesheetUrl = cssSheet.attr('href')!

        const cssContent = await fetchText(next, stylesheetUrl)

        const cssContentWithoutSourceMap = cssContent.replace(/\/\*.*?\*\/\n?/g, '').trim()

        if (isTurbopack && useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0px, 0px)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else if (isTurbopack && !useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0px, 0px)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else if (process.env.NEXT_RSPACK && useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0px, 0px)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else if (useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0,0)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (max-width:767px){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0,0)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:80%}"`
          )
        }

        // Contains a source map
        expect(cssContent).toMatch(/\/\*#\s*sourceMappingURL=(.+\.map)\s*\*\//)

        const sourceMapUrl = /\/\*#\s*sourceMappingURL=(.+\.map)\s*\*\//.exec(cssContent)![1]
        const actualSourceMapUrl = stylesheetUrl.replace(/(?<=^|\/)[^/?]+(?=$|\?)/, sourceMapUrl)

        const sourceMapContent = await fetchText(next, actualSourceMapUrl)
        const sourceMapContentParsed = JSON.parse(sourceMapContent)
        // Ensure it doesn't have a specific path in the snapshot.
        delete sourceMapContentParsed.file
        delete sourceMapContentParsed.sources

        if (isTurbopack) {
          // Turbopack always uses lightningcss
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
               {
                 "mappings": "AAAA,qDACE,2BAKF,0DAIA,mDAIA,uCAIA",
                 "names": [],
                 "sourcesContent": [
                   "@media (480px <= width < 768px) {
                 ::placeholder {
                   color: green;
                 }
               }

               .flex-parsing {
                 flex: 0 0 calc(50% - var(--vertical-gutter));
               }

               .transform-parsing {
                 transform: translate3d(0px, 0px);
               }

               .css-grid-shorthand {
                 grid-column: span 2;
               }

               .g-docs-sidenav .filter::-webkit-input-placeholder {
                 opacity: 80%;
               }
               ",
                 ],
                 "version": 3,
               }
              `
          )
        } else if (process.env.NEXT_RSPACK && !useLightningcss) {
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
                 {
                   "mappings": "AAAA,+CACE,cACE,WACF,CACF,CAEA,cACE,2CACF,CAEA,mBACE,0BACF,CAEA,oBACE,kBACF,CAEA,mDACE,WACF",
                   "names": [],
                   "sourcesContent": [
                     "@media (480px <= width < 768px) {
                   ::placeholder {
                     color: green;
                   }
                 }

                 .flex-parsing {
                   flex: 0 0 calc(50% - var(--vertical-gutter));
                 }

                 .transform-parsing {
                   transform: translate3d(0px, 0px);
                 }

                 .css-grid-shorthand {
                   grid-column: span 2;
                 }

                 .g-docs-sidenav .filter::-webkit-input-placeholder {
                   opacity: 80%;
                 }
                 ",
                   ],
                   "version": 3,
                 }
                `
          )
        } else if (useLightningcss) {
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
                 {
                   "ignoreList": [],
                   "mappings": "AAAA,qDACE,cACE,WACF,CACF,CAEA,cACE,2CACF,CAEA,mBACE,0BACF,CAEA,oBACE,kBACF,CAEA,mDACE,UACF",
                   "names": [],
                   "sourceRoot": "",
                   "sourcesContent": [
                     "@media (min-width: 480px) and (not (min-width: 768px)) {
                   ::placeholder {
                     color: green;
                   }
                 }

                 .flex-parsing {
                   flex: 0 0 calc(50% - var(--vertical-gutter));
                 }

                 .transform-parsing {
                   transform: translate3d(0px, 0px);
                 }

                 .css-grid-shorthand {
                   grid-column: span 2;
                 }

                 .g-docs-sidenav .filter::-webkit-input-placeholder {
                   opacity: .8;
                 }

                 ",
                   ],
                   "version": 3,
                 }
                `
          )
        } else {
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
                  {
                    "ignoreList": [],
                    "mappings": "AAAA,+CACE,cACE,WACF,CACF,CAEA,cACE,2CACF,CAEA,mBACE,0BACF,CAEA,oBACE,kBACF,CAEA,mDACE,WACF",
                    "names": [],
                    "sourceRoot": "",
                    "sourcesContent": [
                      "@media (480px <= width < 768px) {
                    ::placeholder {
                      color: green;
                    }
                  }

                  .flex-parsing {
                    flex: 0 0 calc(50% - var(--vertical-gutter));
                  }

                  .transform-parsing {
                    transform: translate3d(0px, 0px);
                  }

                  .css-grid-shorthand {
                    grid-column: span 2;
                  }

                  .g-docs-sidenav .filter::-webkit-input-placeholder {
                    opacity: 80%;
                  }
                  ",
                    ],
                    "version": 3,
                  }
                `
          )
        }

        const inlineStyle = $('style')
        expect(inlineStyle.length).toBe(1)
        const inlineCssContent = inlineStyle
          .html()!
          .replace(/media-query-test.jsx-[a-f0-9]{16}/g, 'media-query-test.jsx-HASH')
        if (isTurbopack && useLightningcss) {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:#00f}@media (max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        } else if (isTurbopack && !useLightningcss) {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:#00f}@media (max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        } else if (useLightningcss) {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:blue}@media(max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        } else {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:blue}@media(max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        }
      })
    })

    test.describe('with lightningcss', () => {
      const useLightningcss = true
      const next = createNextApp({
        source,
        setup: {
          files: fileRef('fixtures/compilation-and-prefixing'),
          nextConfig: {
            ...cssFixturesNextConfigBase,
            experimental: {
              useLightningcss: true,
            },
          },
          packageJson: {
            browserslist: ['chrome 60'],
          },
        },
      })
      test.beforeAll(() => next.start())
      test.afterAll(() => next.stop())

      test(`should've compiled and prefixed`, async () => {
        const $ = await render$(next, '/')

        const cssSheet = $('link[rel="stylesheet"]')
        expect(cssSheet.length).toBe(1)

        const stylesheetUrl = cssSheet.attr('href')!

        const cssContent = await fetchText(next, stylesheetUrl)

        const cssContentWithoutSourceMap = cssContent.replace(/\/\*.*?\*\/\n?/g, '').trim()

        if (isTurbopack && useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0px, 0px)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else if (isTurbopack && !useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0px, 0px)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else if (process.env.NEXT_RSPACK && useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0px, 0px)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else if (useLightningcss) {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (not (min-width:768px)){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0,0)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:.8}"`
          )
        } else {
          await expectInlineSnapshot(
            cssContentWithoutSourceMap,
            `"@media (min-width:480px) and (max-width:767px){::placeholder{color:green}}.flex-parsing{flex:0 0 calc(50% - var(--vertical-gutter))}.transform-parsing{transform:translate3d(0,0)}.css-grid-shorthand{grid-column:span 2}.g-docs-sidenav .filter::-webkit-input-placeholder{opacity:80%}"`
          )
        }

        // Contains a source map
        expect(cssContent).toMatch(/\/\*#\s*sourceMappingURL=(.+\.map)\s*\*\//)

        const sourceMapUrl = /\/\*#\s*sourceMappingURL=(.+\.map)\s*\*\//.exec(cssContent)![1]
        const actualSourceMapUrl = stylesheetUrl.replace(/(?<=^|\/)[^/?]+(?=$|\?)/, sourceMapUrl)

        const sourceMapContent = await fetchText(next, actualSourceMapUrl)
        const sourceMapContentParsed = JSON.parse(sourceMapContent)
        // Ensure it doesn't have a specific path in the snapshot.
        delete sourceMapContentParsed.file
        delete sourceMapContentParsed.sources

        if (isTurbopack) {
          // Turbopack always uses lightningcss
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
               {
                 "mappings": "AAAA,qDACE,2BAKF,0DAIA,mDAIA,uCAIA",
                 "names": [],
                 "sourcesContent": [
                   "@media (480px <= width < 768px) {
                 ::placeholder {
                   color: green;
                 }
               }

               .flex-parsing {
                 flex: 0 0 calc(50% - var(--vertical-gutter));
               }

               .transform-parsing {
                 transform: translate3d(0px, 0px);
               }

               .css-grid-shorthand {
                 grid-column: span 2;
               }

               .g-docs-sidenav .filter::-webkit-input-placeholder {
                 opacity: 80%;
               }
               ",
                 ],
                 "version": 3,
               }
              `
          )
        } else if (process.env.NEXT_RSPACK && !useLightningcss) {
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
                 {
                   "mappings": "AAAA,+CACE,cACE,WACF,CACF,CAEA,cACE,2CACF,CAEA,mBACE,0BACF,CAEA,oBACE,kBACF,CAEA,mDACE,WACF",
                   "names": [],
                   "sourcesContent": [
                     "@media (480px <= width < 768px) {
                   ::placeholder {
                     color: green;
                   }
                 }

                 .flex-parsing {
                   flex: 0 0 calc(50% - var(--vertical-gutter));
                 }

                 .transform-parsing {
                   transform: translate3d(0px, 0px);
                 }

                 .css-grid-shorthand {
                   grid-column: span 2;
                 }

                 .g-docs-sidenav .filter::-webkit-input-placeholder {
                   opacity: 80%;
                 }
                 ",
                   ],
                   "version": 3,
                 }
                `
          )
        } else if (useLightningcss) {
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
                 {
                   "ignoreList": [],
                   "mappings": "AAAA,qDACE,cACE,WACF,CACF,CAEA,cACE,2CACF,CAEA,mBACE,0BACF,CAEA,oBACE,kBACF,CAEA,mDACE,UACF",
                   "names": [],
                   "sourceRoot": "",
                   "sourcesContent": [
                     "@media (min-width: 480px) and (not (min-width: 768px)) {
                   ::placeholder {
                     color: green;
                   }
                 }

                 .flex-parsing {
                   flex: 0 0 calc(50% - var(--vertical-gutter));
                 }

                 .transform-parsing {
                   transform: translate3d(0px, 0px);
                 }

                 .css-grid-shorthand {
                   grid-column: span 2;
                 }

                 .g-docs-sidenav .filter::-webkit-input-placeholder {
                   opacity: .8;
                 }

                 ",
                   ],
                   "version": 3,
                 }
                `
          )
        } else {
          await expectInlineSnapshot(
            sourceMapContentParsed,
            `
                  {
                    "ignoreList": [],
                    "mappings": "AAAA,+CACE,cACE,WACF,CACF,CAEA,cACE,2CACF,CAEA,mBACE,0BACF,CAEA,oBACE,kBACF,CAEA,mDACE,WACF",
                    "names": [],
                    "sourceRoot": "",
                    "sourcesContent": [
                      "@media (480px <= width < 768px) {
                    ::placeholder {
                      color: green;
                    }
                  }

                  .flex-parsing {
                    flex: 0 0 calc(50% - var(--vertical-gutter));
                  }

                  .transform-parsing {
                    transform: translate3d(0px, 0px);
                  }

                  .css-grid-shorthand {
                    grid-column: span 2;
                  }

                  .g-docs-sidenav .filter::-webkit-input-placeholder {
                    opacity: 80%;
                  }
                  ",
                    ],
                    "version": 3,
                  }
                `
          )
        }

        const inlineStyle = $('style')
        expect(inlineStyle.length).toBe(1)
        const inlineCssContent = inlineStyle
          .html()!
          .replace(/media-query-test.jsx-[a-f0-9]{16}/g, 'media-query-test.jsx-HASH')
        if (isTurbopack && useLightningcss) {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:#00f}@media (max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        } else if (isTurbopack && !useLightningcss) {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:#00f}@media (max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        } else if (useLightningcss) {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:blue}@media(max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        } else {
          await expectInlineSnapshot(
            inlineCssContent,
            `".media-query-test.jsx-HASH{color:blue}@media(max-width:400px){.media-query-test.jsx-HASH{color:orange}}"`
          )
        }
      })
    })
  })
})

// https://github.com/vercel/next.js/issues/15468
test.describe('CSS Property Ordering', () => {
  test.describe('without lightningcss', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/next-issue-15468'),
        nextConfig: {
          ...cssFixturesNextConfigBase,
          experimental: {
            useLightningcss: false,
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should have the border width (property ordering)', async ({ browser }) => {
      await openPage(browser, next, '/')
      const width1 = await computedCss(browser, '.test1', 'border-width')
      await expectInlineSnapshot(width1, `"0px"`)

      const width2 = await computedCss(browser, '.test2', 'border-width')
      await expectInlineSnapshot(width2, `"5px"`)
    })
  })

  test.describe('with lightningcss', () => {
    const next = createNextApp({
      source,
      setup: {
        files: fileRef('fixtures/next-issue-15468'),
        nextConfig: {
          ...cssFixturesNextConfigBase,
          experimental: {
            useLightningcss: true,
          },
        },
      },
    })
    test.beforeAll(() => next.start())
    test.afterAll(() => next.stop())

    test('should have the border width (property ordering)', async ({ browser }) => {
      await openPage(browser, next, '/')
      const width1 = await computedCss(browser, '.test1', 'border-width')
      await expectInlineSnapshot(width1, `"0px"`)

      const width2 = await computedCss(browser, '.test2', 'border-width')
      await expectInlineSnapshot(width2, `"5px"`)
    })
  })
})
