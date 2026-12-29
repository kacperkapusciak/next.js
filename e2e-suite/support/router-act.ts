import { createRequire } from 'node:module'
import type { LivePage } from './open.ts'

type CreateAct = typeof import('../../test/lib/router-act.ts').createRouterAct
export type RouterAct = ReturnType<CreateAct>

const { requireFromRepo, setup } = createRequire(import.meta.url)('./repo-require.cjs')
await setup()
const createAct: CreateAct = requireFromRepo('./test/lib/router-act.ts').createRouterAct

/** The repo's `createRouterAct`, whose types come from its own Playwright copy. */
export const createRouterAct = (page: LivePage, options?: Parameters<CreateAct>[1]) =>
  createAct(page as unknown as Parameters<CreateAct>[0], options)
