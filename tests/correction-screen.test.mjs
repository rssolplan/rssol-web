import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { transformSync } from "../node_modules/esbuild/lib/main.js";
import { createCorrectionOutbox } from "../src/services/correctionOutbox.js";

const source = fs.readFileSync(new URL("../src/pages/attendance/AttendanceCorrections.jsx", import.meta.url), "utf8");
const compiled = transformSync(source, { loader: "jsx", format: "cjs", jsx: "automatic" }).code;
const date = "2026-12-09";
const row = overrides => ({ id: 10, storeId: 11, workDate: date, status: "PENDING", requestedBy: 8,
  original: { checkInTime: null, checkOutTime: null, workStartTime: `${date}T09:00:00`, workEndTime: `${date}T18:00:00` },
  proposed: { checkInTime: `${date}T09:00:00`, checkOutTime: null }, reason: "출근 누락", ...overrides });
const failure = () => Object.assign(Error("temporary detail failure"), { response: { status: 503 } });

function screen({ owner = false, storageValues = new Map(), initialRows = [], idSeed = 0 } = {}) {
  const hooks = [], effects = [], calls = [];
  let cursor = 0, version = 0, current, nextId = idSeed;
  const outbox = createCorrectionOutbox({ getItem: key => storageValues.get(key) || null,
    setItem: (key, value) => storageValues.set(key, value), removeItem: key => storageValues.delete(key) });
  const client = {
    async list(scope, type) { calls.push(["list", type]); return type === "REVIEW" ? [row()] : initialRows; },
    async context() { return { storeId: 11, workDate: date, baseRevision: "f".repeat(64), hasSchedule: true, current: { checkInTime: null, checkOutTime: null } }; },
    async create(scope, body) { calls.push(["create", body]); return row({ requestedBy: 7 }); },
    async detail() { calls.push(["detail"]); return row(); },
    async review(scope, id, body) { calls.push(["review", body]); return row({ status: "APPROVED" }); },
  };
  const equal = (before, after) => before?.length === after?.length && before.every((value, index) => value === after[index]);
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!hooks[index]) hooks[index] = { value: typeof initial === "function" ? initial() : initial };
      return [hooks[index].value, value => { hooks[index].value = typeof value === "function" ? value(hooks[index].value) : value; }];
    },
    useRef(initial) { const index = cursor++; if (!hooks[index]) hooks[index] = { current: initial }; return hooks[index]; },
    useCallback(callback, dependencies) { const index = cursor++; if (!hooks[index] || !equal(hooks[index].dependencies, dependencies)) hooks[index] = { dependencies, callback }; return hooks[index].callback; },
    useEffect(callback, dependencies) {
      const index = cursor++;
      if (!hooks[index] || !equal(hooks[index].dependencies, dependencies)) { hooks[index] = { dependencies }; effects.push(callback); }
    },
  };
  const jsx = (type, props) => ({ type, props });
  const modules = {
    react,
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    "react-router-dom": { useNavigate: () => () => {} },
    "../../services/Api.js": { default: { get: async () => ({ data: { workDate: date } }) } },
    "../../services/CorrectionService.js": { correctionClient: client, correctionOutbox: outbox,
      getCorrectionScope: async () => ({ userId: 7, storeId: 11, position: owner ? "OWNER" : "STAFF" }) },
    "../../services/session.js": { getSessionVersion: () => version },
  };
  const moduleState = { exports: {} };
  vm.runInNewContext(compiled, { module: moduleState, exports: moduleState.exports, require: name => ({ __esModule: true, ...modules[name] }),
    crypto: { randomUUID: () => `00000000-0000-4000-8000-${String(++nextId).padStart(12, "0")}` } });
  const render = () => { cursor = 0; current = moduleState.exports.default(); return current; };
  const all = node => !node || typeof node !== "object" ? [] : Array.isArray(node) ? node.flatMap(all) : [node, ...all(node.props?.children)];
  const find = predicate => all(current).find(predicate);
  const button = text => {
    const match = find(node => node.type === "button" && node.props.children === text);
    assert.ok(match, `button ${text}`); return match;
  };
  const input = name => { const match = find(node => node.props?.["aria-label"] === name); assert.ok(match, `input ${name}`); return match; };
  const flush = async () => { for (let step = 0; step < 5; step++) { while (effects.length) effects.shift()(); await new Promise(resolve => setImmediate(resolve)); render(); } };
  render();
  return { client, calls, render, flush, button, input, outbox, storageValues, setVersion: value => { version = value; } };
}

test("actual correction screen retries GET detail after accepted request without creating a second request", async () => {
  const s = screen(); await s.flush();
  s.input("요청 출근 시각").props.onChange({ target: { value: `${date}T09:00` } });
  s.input("정정 요청 사유").props.onChange({ target: { value: "출근 누락" } }); s.render();
  let details = 0;
  s.client.detail = async () => { details++; if (details === 1) throw failure(); return row({ requestedBy: 7 }); };
  s.button("정정 요청 보내기").props.onClick(); await s.flush();
  assert.equal(s.input("정정 요청 사유").props.disabled, true);
  s.button("같은 정정 요청 처리 다시 확인").props.onClick(); await s.flush();
  assert.equal(s.calls.filter(call => call[0] === "create").length, 1);
  assert.equal(details, 2);
});

test("actual owner review screen does not POST review again after accepted review and failed detail GET", async () => {
  const s = screen({ owner: true }); await s.flush();
  s.button("매장 검토할 요청").props.onClick(); await s.flush();
  // List text is a JSX children array, so use the actual button containing the row ID.
  const findRowButton = node => !node || typeof node !== "object" ? null : Array.isArray(node) ? node.map(findRowButton).find(Boolean)
    : node.type === "button" && Array.isArray(node.props.children) && node.props.children.includes(10) ? node : findRowButton(node.props?.children);
  findRowButton(s.render()).props.onClick(); await s.flush();
  s.input("검토 사유").props.onChange({ target: { value: "실제 출근 확인" } }); s.render();
  let details = 0;
  s.client.detail = async () => { details++; if (details === 1) throw failure(); return row({ status: "APPROVED", reviewedBy: 7, reviewReason: "실제 출근 확인" }); };
  s.button("정정 승인").props.onClick(); await s.flush();
  s.button("검토 처리 결과 다시 확인").props.onClick(); await s.flush();
  assert.equal(s.calls.filter(call => call[0] === "review").length, 1);
  assert.equal(details, 2);
});

test("actual correction screen stops follow-up reads when the session changes while create is pending", async () => {
  const s = screen(); await s.flush();
  s.input("요청 출근 시각").props.onChange({ target: { value: `${date}T09:00` } });
  s.input("정정 요청 사유").props.onChange({ target: { value: "출근 누락" } }); s.render();
  let release, details = 0;
  s.client.create = async () => { await new Promise(resolve => { release = resolve; }); return row(); };
  s.client.detail = async () => { details++; return row(); };
  s.button("정정 요청 보내기").props.onClick();
  s.setVersion(1); release(); await s.flush();
  assert.equal(details, 0);
});

test("reloaded correction screen recovers a committed request by MINE requestId without another POST", async () => {
  const s = screen(); await s.flush();
  s.input("요청 출근 시각").props.onChange({ target: { value: `${date}T09:00` } });
  s.input("정정 요청 사유").props.onChange({ target: { value: "출근 누락" } }); s.render();
  let accepted;
  s.client.create = async (scope, body) => { accepted = body; throw Error("response lost after server commit"); };
  s.button("정정 요청 보내기").props.onClick(); await s.flush();
  assert.equal(s.storageValues.size, 1);
  const restored = screen({ storageValues: s.storageValues, initialRows: [row({ requestedBy: 7, requestId: accepted.requestId })], idSeed: 200 });
  await restored.flush();
  assert.equal(restored.calls.filter(call => call[0] === "create").length, 0);
  assert.equal(restored.storageValues.size, 0);
  assert.equal(restored.button("정정 요청 보내기").props.disabled, true);
});

test("reloaded unknown correction keeps original body and UUID until explicit retry, never automatic POST", async () => {
  const s = screen(); await s.flush();
  s.input("요청 출근 시각").props.onChange({ target: { value: `${date}T09:00` } });
  s.input("정정 요청 사유").props.onChange({ target: { value: "출근 누락" } }); s.render();
  let original;
  s.client.create = async (scope, body) => { original = body; throw Error("offline"); };
  s.button("정정 요청 보내기").props.onClick(); await s.flush();
  const restored = screen({ storageValues: s.storageValues, idSeed: 200 }); await restored.flush();
  assert.equal(restored.calls.filter(call => call[0] === "create").length, 0);
  restored.button("같은 정정 요청 처리 다시 확인").props.onClick(); await restored.flush();
  const retry = restored.calls.find(call => call[0] === "create")[1];
  assert.equal(retry.requestId, original.requestId); assert.equal(retry.reason, original.reason);
});
