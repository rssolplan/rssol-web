import { useSyncExternalStore } from 'react';

const query = '(min-width: 900px)';
export const isDesktop = () => window.matchMedia(query).matches;

function subscribe(notify) {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export default function useDesktop() {
  return useSyncExternalStore(subscribe, isDesktop);
}
