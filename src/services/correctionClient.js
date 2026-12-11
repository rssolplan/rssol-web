export function createCorrectionClient({ api, getVersion, createId }) {
  const active = new Map();
  const run = async (scope, operation) => {
    const version = getVersion();
    const check = () => { if (getVersion() !== version) throw new Error("로그인 또는 매장이 변경됐습니다. 새 화면에서 다시 확인해 주세요."); };
    check(); const result = await operation(check); check(); return result;
  };
  const bodyOf = async (scope, response, check) => {
    const { data } = await response; check();
    if (Number(data.storeId) !== Number(scope.storeId)) throw new Error("정정 요청의 매장 정보가 일치하지 않습니다.");
    return data;
  };
  return {
    context: (scope, workDate) => run(scope, check => bodyOf(scope, api.get("attendance/corrections/context", { params: { storeId: scope.storeId, workDate } }), check)),
    list: (scope, listScope) => run(scope, async check => {
      const { data } = await api.get("attendance/corrections", { params: { storeId: scope.storeId, scope: listScope } }); check();
      if (!Array.isArray(data) || data.some(item => Number(item.storeId) !== Number(scope.storeId))) throw new Error("정정 목록의 매장 정보를 확인할 수 없습니다.");
      return data;
    }),
    detail: (scope, id) => run(scope, check => bodyOf(scope, api.get(`attendance/corrections/${id}`, { params: { storeId: scope.storeId } }), check)),
    create: (scope, body) => run(scope, check => bodyOf(scope, api.post("attendance/corrections", { ...body, storeId: scope.storeId }), check)),
    review: (scope, id, body) => {
      const key = `${scope.userId}:${scope.storeId}:${id}:${getVersion()}`;
      if (active.has(key)) return active.get(key);
      const task = run(scope, check => bodyOf(scope, api.post(`attendance/corrections/${id}/review`, { requestId: createId(), ...body, storeId: scope.storeId }), check)).finally(() => active.delete(key));
      active.set(key, task); return task;
    },
  };
}
