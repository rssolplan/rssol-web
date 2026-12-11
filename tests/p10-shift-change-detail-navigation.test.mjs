import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transformSync } from '../node_modules/esbuild/lib/main.js';
import { screenRuntime, textOf } from './helpers/screen-runtime.mjs';
import * as draft from '../src/services/shiftChangeDraft.js';
import * as planDraft from '../src/services/schedulePlanDraft.js';

const workspaceCode = transformSync(fs.readFileSync(new URL('../src/pages/shiftChanges/ShiftChangesWorkspace.jsx', import.meta.url), 'utf8'), { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
const clone = value => JSON.parse(JSON.stringify(value));
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const fixture = id => ({ id, storeId: 7, kind: 'SWAP', state: 'OPEN', revision: 1, planId: 12,
  requesterName: '시험 직원', startDatetime: '2026-12-14T23:00:00', endDatetime: '2026-12-15T00:00:00', headcount: 1,
  reason: `상세 전용 본문 ${id}`, actions: {}, responses: [], history: [] });

function screen(query = '') {
  const s = screenRuntime(), moves = [], calls = [], nodes = new Map();
  let version = 0;
  const scope = { userId: 11, storeId: 7, position: 'STAFF' };
  const services = {
    getShiftChangeScope: async () => clone(scope),
    getShiftChangeContext: async () => ({ storeId: scope.storeId, position: 'STAFF', shifts: [] }),
    listShiftChanges: async () => [fixture(41), fixture(42), fixture(43)],
    getShiftChange: async id => { calls.push(id); return fixture(id); },
  };
  const Component = s.load(workspaceCode, {
    'react-router-dom': { useNavigate: () => () => {}, useSearchParams: () => [new URLSearchParams(query), next => { query = new URLSearchParams(next).toString(); }] },
    '../../components/layout/header/TopBar.jsx': { default: () => null },
    '../../services/ShiftChangeService.js': { ...Object.fromEntries(Object.keys(services).map(name => [name, (...args) => services[name](...args)])),
      shiftChangeClient: { recover: async () => null, pending: () => null } },
    '../../services/session.js': { getSessionVersion: () => version },
    '../../services/shiftChangeDraft.js': draft,
    '../../services/schedulePlanDraft.js': planDraft,
    '../../styles/scheduleWorkspace.css': {}, '../../styles/shiftChanges.css': {},
  });
  // Simulate React attaching actual JSX refs at commit, before its effects run.
  const attach = tree => {
    if (!tree || typeof tree !== 'object') return;
    if (Array.isArray(tree)) { tree.forEach(attach); return; }
    const ref = tree.props?.ref;
    if (ref && typeof ref === 'object') {
      let node = nodes.get(ref);
      if (!node) {
        node = { focus(options) { moves.push({ kind: 'focus', heading: this.heading, options: clone(options) }); },
          scrollIntoView(options) { moves.push({ kind: 'scroll', heading: this.heading, options: clone(options), topMargin: this.topMargin }); } };
        nodes.set(ref, node);
      }
      node.heading = textOf(tree.props.children[0]).replace(/\s+/g, ' ').trim(); node.topMargin = tree.props.style?.scrollMarginTop;
      ref.current = node;
    }
    attach(tree.props?.children);
  };
  s.start(() => {
    const tree = Component();
    for (const ref of nodes.keys()) ref.current = null;
    attach(tree); return tree;
  });
  return { ...s, moves, calls, services, query: () => query,
    setQuery(next) { query = next; s.render(); }, setVersion(next) { version = next; } };
}

test('initial linked detail scrolls below the fixed header and takes keyboard focus once', async () => {
  const s = screen('change=41&plan=12'); await s.flush();
  assert.deepEqual(s.moves, [
    { kind: 'focus', heading: '대타 요청 41', options: { preventScroll: true } },
    { kind: 'scroll', heading: '대타 요청 41', options: { block: 'start', behavior: 'auto' }, topMargin: 76 },
  ]);
  const detail = s.input('변경 요청 상세');
  assert.equal(detail.props.tabIndex, -1);
  assert.equal(detail.props.style.scrollMarginTop, 76);
  await s.flush(); assert.equal(s.moves.length, 2);
});

test('reclicking an already selected detail moves every time without a redundant GET or lost filter', async () => {
  const s = screen('change=41&plan=12'); await s.flush();
  const initialGets = s.calls.length;
  for (let attempt = 0; attempt < 2; attempt++) {
    s.button('요청 41 상세 보기').props.onClick(); await s.flush();
    assert.equal(s.moves.length, 4 + attempt * 2);
    assert.equal(s.moves.at(-1).heading, '대타 요청 41');
    assert.equal(new URLSearchParams(s.query()).get('plan'), '12');
  }
  assert.equal(s.calls.length, initialGets);
  await s.button('서버 상태 다시 조회').props.onClick(); await s.flush();
  assert.equal(s.moves.length, 6, 'ordinary refresh must not steal focus');
});

test('new selection waits for its latest asynchronous detail; stale earlier selection never moves focus', async () => {
  const s = screen('plan=12'); await s.flush();
  assert.equal(s.moves.length, 0);
  const first = deferred(), second = deferred();
  s.services.getShiftChange = id => id === 41 ? first.promise : second.promise;
  s.button('요청 41 상세 보기').props.onClick(); await s.flush();
  assert.equal(s.moves.length, 0);
  s.setQuery('change=42&plan=12'); await s.flush();
  first.resolve(fixture(41)); await s.flush(); assert.equal(s.moves.length, 0);
  second.resolve(fixture(42)); await s.flush();
  assert.equal(s.moves.length, 2); assert.equal(s.moves[0].heading, '대타 요청 42');
  assert.equal(s.moves[1].heading, '대타 요청 42');
});

test('lost selection, changed session, foreign store, or unmount prevents late detail navigation', async () => {
  for (const boundary of ['selection', 'session', 'store', 'unmount']) {
    const s = screen(), wait = deferred(); await s.flush();
    s.services.getShiftChange = () => wait.promise;
    s.button('요청 41 상세 보기').props.onClick(); await s.flush();
    if (boundary === 'selection') s.setQuery('');
    if (boundary === 'session') s.setVersion(1);
    if (boundary === 'unmount') s.unmount();
    wait.resolve({ ...fixture(41), ...(boundary === 'store' ? { storeId: 8 } : {}) }); await s.flush();
    assert.equal(s.moves.length, 0, boundary);
    assert.equal(s.hasText('상세 전용 본문 41'), false, boundary);
  }
});

test('explicit detail selection retries a failed selected GET and navigates only after success', async () => {
  const s = screen('change=41');
  s.services.getShiftChange = async () => { throw Error('조회 실패'); }; await s.flush();
  assert.equal(s.moves.length, 0);
  s.services.getShiftChange = async id => fixture(id);
  s.button('요청 41 상세 보기').props.onClick(); await s.flush();
  assert.equal(s.moves.length, 2); assert.equal(s.moves.at(-1).heading, '대타 요청 41');
});
