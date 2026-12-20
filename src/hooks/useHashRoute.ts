import { useCallback, useEffect, useState } from 'react';
import type { RouteId } from '../types';

const ROUTES: RouteId[] = ['range', 'suite', 'playground', 'defenses', 'method'];

function parseHash(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, '').split(/[/?]/)[0];
  return ROUTES.includes(raw as RouteId) ? (raw as RouteId) : 'range';
}

export function useHashRoute(): [RouteId, (route: RouteId) => void] {
  const [route, setRoute] = useState<RouteId>(() => parseHash());

  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onChange);
    if (!window.location.hash) window.history.replaceState(null, '', '#/range');
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = useCallback((next: RouteId) => {
    if (window.location.hash !== `#/${next}`) window.location.hash = `#/${next}`;
  }, []);

  return [route, navigate];
}
