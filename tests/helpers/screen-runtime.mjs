import assert from 'node:assert/strict';
import vm from 'node:vm';

export const textOf = node => node == null ? '' : typeof node === 'object' ? Array.isArray(node) ? node.map(textOf).join(' ') : textOf(node.props?.children) : String(node);
export function screenRuntime() {
  const hooks = [], effects = []; let cursor = 0, current, component;
  const equal = (a, b) => a?.length === b?.length && a.every((value, index) => value === b[index]);
  const react = {
    useState(initial) { const at = cursor++; if (!hooks[at]) hooks[at] = { value: typeof initial === 'function' ? initial() : initial }; return [hooks[at].value, value => { hooks[at].value = typeof value === 'function' ? value(hooks[at].value) : value; }]; },
    useRef(initial) { const at = cursor++; if (!hooks[at]) hooks[at] = { current: initial }; return hooks[at]; },
    useCallback(callback, deps) { const at = cursor++; if (!hooks[at] || !equal(hooks[at].deps, deps)) hooks[at] = { callback, deps }; return hooks[at].callback; },
    useEffect(setup, deps) { const at = cursor++; if (!hooks[at] || !equal(hooks[at].deps, deps)) { const prior = hooks[at], next = { setup, deps, effect: true }; hooks[at] = next; effects.push(() => { prior?.cleanup?.(); next.cleanup = setup(); }); } },
  };
  const jsx = (type, props) => ({ type, props });
  const load = (code, modules, globals = {}, exportName = 'default') => {
    const module = { exports: {} };
    vm.runInNewContext(code, { module, exports: module.exports, require: name => {
      if (name === 'react') return { __esModule: true, ...react };
      if (name === 'react/jsx-runtime') return { __esModule: true, jsx, jsxs: jsx, Fragment: 'fragment' };
      assert.ok(Object.hasOwn(modules, name), `mock ${name}`); return { __esModule: true, ...modules[name] };
    }, navigator: { onLine: true }, Date, Intl, ...globals }); return module.exports[exportName];
  };
  const all = node => node == null || typeof node !== 'object' ? [] : Array.isArray(node) ? node.flatMap(all) : [node, ...all(node.props?.children)];
  const render = () => { cursor = 0; current = component(); };
  const find = predicate => all(current).find(predicate);
  const api = {
    load, render, start(next) { component = next; render(); },
    async flush() { for (let step = 0; step < 12; step++) { while (effects.length) effects.shift()(); await new Promise(resolve => setImmediate(resolve)); render(); } },
    input(label) { const node = find(node => node.props?.['aria-label'] === label); assert.ok(node, `input ${label}`); return node; },
    button(label) { const node = find(node => node.type === 'button' && textOf(node.props.children).replace(/\s+/g, ' ').trim() === label); assert.ok(node, `button ${label}`); return node; },
    hasButton(label) { return !!find(node => node.type === 'button' && textOf(node.props.children).replace(/\s+/g, ' ').trim() === label); },
    component(name, label) { const node = find(node => typeof node.type === 'function' && node.type.name === name && (!label || node.props.label === label)); assert.ok(node, `component ${name} ${label || ''}`); return node; },
    hasText(value) { return textOf(current).includes(value); },
    change(label, value) { api.input(label).props.onChange({ target: { value, checked: value } }); render(); },
    unmount() { for (const hook of hooks) hook.cleanup?.(); },
  };
  return api;
}
