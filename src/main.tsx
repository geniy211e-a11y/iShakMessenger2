import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {initI18n} from './i18n';
import './index.css';

initI18n();

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const preventZoomEvent = (e: Event) => {
    e.preventDefault();
  };

  document.addEventListener('gesturestart', preventZoomEvent, {passive: false});
  document.addEventListener('gesturechange', preventZoomEvent, {passive: false});
  document.addEventListener('gestureend', preventZoomEvent, {passive: false});

  const preventMultiTouchZoom = (e: TouchEvent) => {
    if (e.touches.length > 1) {
      e.preventDefault();
    }
  };
  document.addEventListener('touchstart', preventMultiTouchZoom, {passive: false});
  document.addEventListener('touchmove', preventMultiTouchZoom, {passive: false});

  window.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    },
    {passive: false},
  );

  window.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '_', '0'].includes(e.key)) {
      e.preventDefault();
    }
  });
}

registerSW({immediate: true});

createRoot(document.getElementById('root')!).render(<App />);
