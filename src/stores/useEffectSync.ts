import { useEffect } from 'react';

export function useEffectSync(effect: () => void, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(effect, deps);
}
