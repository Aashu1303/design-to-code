import { useEffect, useState } from 'react';
import type { LiveState } from '@dac/cli/live';

export type { LiveState };

// The dev server compiles the project and pushes the result over Vite's
// websocket; the page asks for the current one on load and after reconnects.
export function useLive(): LiveState | undefined {
  const [state, setState] = useState<LiveState>();
  useEffect(() => {
    const hot = import.meta.hot;
    if (!hot) return;
    hot.on('dac:update', setState);
    hot.send('dac:ready', {});
    return () => hot.off('dac:update', setState);
  }, []);
  return state;
}
