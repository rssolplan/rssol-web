import test from 'node:test';
import assert from 'node:assert/strict';
import { nativeAuthReturn } from '../src/services/nativeAuthReturn.js';
const state = 'alsol1_' + 'a'.repeat(43);
const ticket = '12345678-1234-1234-1234-123456789abc';
const prefix = 'com.rssolplan.app://oauth/kakao?state=' + state;
test('app ticket and cancellation have a fixed callback with no other fields', () => {
  assert.equal(nativeAuthReturn('#ticket='+ticket+'&state='+state),prefix+'&ticket='+ticket);
  assert.equal(nativeAuthReturn('#error=oauth_denied&state='+state),prefix+'&error=oauth_denied');
});
test('ordinary web sessions, duplicate keys, mixed results and unknown payloads stay out of the app', () => {
  const valid = '#state='+state+'&ticket='+ticket;
  for (const hash of [valid.replace('alsol1_',''),valid+'&state='+state,valid+'&accessToken=example',valid+'&error=oauth_denied',valid+'&redirect_uri=other',valid+'!', '#state='+state+'&error=other','']) assert.equal(nativeAuthReturn(hash),null);
});

test('authentication callbacks never initialize analytics, regular pages still do', async () => {
  const {readFileSync} = await import('node:fs');
  const {runInNewContext} = await import('node:vm');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const source = html.match(/<script>([\s\S]+?)<\/script>/)[1];
  for (const pathname of ['/auth/kakao/callback', '/auth/kakao/callback/', '/login']) {
    const window = { location: { pathname } };
    const tags = [];
    const document = { createElement: () => ({}), head: { appendChild: (tag) => tags.push(tag) } };
    runInNewContext(source, { window, document });
    assert.equal(tags.length, pathname === '/login' ? 1 : 0);
    assert.equal(!!window.dataLayer, pathname === '/login');
  }
});
