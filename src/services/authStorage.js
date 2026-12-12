export const DEMO_TAB_KEY = 'rssol.demo.tab.v1';

export const isDemoTab = () => sessionStorage.getItem(DEMO_TAB_KEY) === 'true';
export const getAuthStorage = () => isDemoTab() ? sessionStorage : localStorage;

// A demo tab must never read the owner's shared credentials, including after logout.
export function beginDemoTab() {
  sessionStorage.setItem(DEMO_TAB_KEY, 'true');
  if (!isDemoTab()) throw new Error('직원 시연 전용 창을 준비하지 못했어요.');
}
