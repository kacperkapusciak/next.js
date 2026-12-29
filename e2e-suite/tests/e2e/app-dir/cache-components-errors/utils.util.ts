import { loadRepoHelper } from '../../../../support/overlay.ts'

// The source folder's own `utils.ts`: pure functions over the CLI output.
export const { getDeterministicOutput, getPrerenderOutput } = await loadRepoHelper<
  typeof import('../../../../../test/e2e/app-dir/cache-components-errors/utils.ts')
>('test/e2e/app-dir/cache-components-errors/utils.ts')
