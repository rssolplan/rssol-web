import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { transformSync } from 'esbuild';
import { screenRuntime } from './helpers/screen-runtime.mjs';

for (const [role, page] of [['owner', 'OwnerPage'], ['employee', 'EmployeePage']]) {
  test(role + ' sees a retry action and no editable sample profile after a failed load', async () => {
    const source = readFileSync(new URL('../src/pages/' + role + '/mypage/' + page + '.jsx', import.meta.url), 'utf8');
    const code = transformSync(source, { loader: 'jsx', format: 'cjs', jsx: 'automatic' }).code;
    const modules = {};
    for (const [, dependency] of source.matchAll(/from "([^"]+)"/g)) {
      modules[dependency] = { default: dependency };
    }
    function InfoBox() {}
    modules['../../../components/mypage/InfoBox.jsx'] = { default: InfoBox };
    modules['react-router-dom'] = { useNavigate: () => () => {} };
    modules['../../../services/MypageService.js'] = {
      async getActiveStore() { throw Object.assign(new Error('fixture'), {response: {status: 503}}); }
    };
    const screen = screenRuntime();
    let retries = 0;
    const output = [];
    screen.start(screen.load(code, modules, {
      console: { error: (...args) => output.push(args) },
      window: { location: { reload: () => { retries++; } } },
    }));
    await screen.flush();
    assert.equal(screen.component('InfoBox').props.myData.length, 0);
    assert.ok(screen.hasText('내 정보를 불러오지 못했어요.'));
    assert.deepEqual(output, [['요청 실패', 503]]);
    screen.button('다시 시도').props.onClick();
    assert.equal(retries, 1);
  });
}
