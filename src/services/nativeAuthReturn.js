// The backend accepts HTTPS web callbacks. Only a native PKCE request can
// redeem this short-lived ticket. Never send a web login or tokens to an app.
export function nativeAuthReturn(hash) {
  const query = new URLSearchParams(hash.replace(/^#/, ''));
  const state = query.get('state');
  if (!/^alsol1_[A-Za-z0-9_-]{43}$/.test(state ?? '')) return null;
  if ([...query.keys()].length !== 2) return null;
  const ticket = query.get('ticket');
  const error = query.get('error');
  const target = 'com.rssolplan.app://oauth/kakao?state=' + state;
  if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(ticket ?? '')) {
    return target + '&ticket=' + ticket;
  }
  return ['oauth_denied','login_failed'].includes(error) ? target + '&error=' + error : null;
}
