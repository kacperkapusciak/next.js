// Ported from test/development/app-dir/react-performance-track/react-performance-track.partial-prefetching.message-port.test.ts
import { registerReactPerformanceTrack } from './react-performance-track.util.ts'

registerReactPerformanceTrack({
  source:
    'test/development/app-dir/react-performance-track/react-performance-track.partial-prefetching.message-port.test.ts',
  hostEnv: {
    __NEXT_PARTIAL_PREFETCHING: 'true',
    __NEXT_SEQUENTIAL_TASK_SCHEDULING: 'unstable_message-port',
  },
})
