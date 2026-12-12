// Reset only known per-store demo work. Authentication and other stores stay intact.
const DEMO_CACHE = /^rssol\.(?:attendance|correction|schedule-plan|shift-change|payroll-rule|wage-history)\.pending\.v1:[1-9]\d*:([1-9]\d*)(?::|$)/;

export function clearDemoStoreCache(storage, storeId) {
  if (!Number.isSafeInteger(storeId) || storeId < 1)
    throw new Error('초기화한 시연 매장을 확인할 수 없습니다.');
  const keys = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (Number(DEMO_CACHE.exec(key || '')?.[1]) === storeId) keys.push(key);
  }
  keys.forEach(key => storage.removeItem(key));
}
