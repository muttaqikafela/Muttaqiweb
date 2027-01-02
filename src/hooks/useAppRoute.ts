import { useEffect, useState } from 'react';
import { ParsedAppRoute, parseAppHash, ROUTE_CHANGE_EVENT } from '../utils/adminRoutes';

export const useAppRoute = (): ParsedAppRoute => {
  const [route, setRoute] = useState<ParsedAppRoute>(() => parseAppHash());

  useEffect(() => {
    const sync = () => {
      setRoute((prev) => {
        const next = parseAppHash();
        if (prev.rawHash === next.rawHash) return prev;
        return next;
      });
    };

    window.addEventListener('hashchange', sync);
    window.addEventListener(ROUTE_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener(ROUTE_CHANGE_EVENT, sync);
    };
  }, []);

  return route;
};
