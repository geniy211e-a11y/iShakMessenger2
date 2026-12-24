import { useEffect, useRef } from 'react';

interface HistoryStateShape {
  ishakNav?: boolean;
  ishakDepth?: number;
}

/**
 * Intercepts browser/Android edge-swipe Back navigation (popstate) so navigating back
 * closes open modals, pickers, or the active mobile chat instead of exiting the app/browser.
 */
export function useMobileBackNavigation(depth: number, onBack: () => void): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  const lastDepthRef = useRef(0);
  const pushedCountRef = useRef(0);
  const handlingPopRef = useRef(false);
  const ignorePopCountRef = useRef(0);

  // Initialize base history entry safely once
  useEffect(() => {
    try {
      const current = (window.history.state || {}) as HistoryStateShape;
      if (!current.ishakNav) {
        window.history.replaceState({ ...current, ishakNav: true, ishakDepth: 0 }, '');
      }
      pushedCountRef.current = typeof current.ishakDepth === 'number' ? current.ishakDepth : 0;
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }
  }, []);

  // Synchronize React layer depth with browser history stack
  useEffect(() => {
    const prevDepth = lastDepthRef.current;
    lastDepthRef.current = depth;

    if (handlingPopRef.current) {
      handlingPopRef.current = false;
      return;
    }

    try {
      if (depth > prevDepth) {
        for (let d = prevDepth + 1; d <= depth; d += 1) {
          window.history.pushState({ ishakNav: true, ishakDepth: d }, '');
          pushedCountRef.current += 1;
        }
      } else if (depth < prevDepth) {
        const diff = prevDepth - depth;
        const canPop = Math.min(diff, pushedCountRef.current);
        if (canPop > 0) {
          ignorePopCountRef.current += 1;
          pushedCountRef.current -= canPop;
          window.history.go(-canPop);
        }
      }
    } catch {
      // Ignore history API restrictions
    }
  }, [depth]);

  // Listen for Android swipe-back / browser back button
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        return;
      }

      const nextState = (e.state || {}) as HistoryStateShape;
      const nextDepth = typeof nextState.ishakDepth === 'number' ? nextState.ishakDepth : 0;
      pushedCountRef.current = Math.max(0, nextDepth);

      // Give nested UI layers (pickers, lightboxes, delete confirmation) first chance to handle Back
      const backEvent = new CustomEvent('ishak:back', { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented) {
        // Re-push depth so nested UI closing doesn't desync parent chat/modal history
        try {
          window.history.pushState({ ishakNav: true, ishakDepth: lastDepthRef.current }, '');
          pushedCountRef.current = lastDepthRef.current;
        } catch {
          // ignore
        }
        return;
      }

      if (lastDepthRef.current > 0) {
        handlingPopRef.current = true;
        onBackRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
}
