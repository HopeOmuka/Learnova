import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Resets the window scroll position on every route change. Without this,
 * navigating from a long page (e.g. the login form or a list) could open the
 * next page halfway down. In-page anchor/history restoration is not used by
 * this app, so top-on-navigation is the expected behaviour.
 */
export function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}
