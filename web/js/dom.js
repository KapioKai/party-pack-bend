/* Party Pack Bend — Safe DOM Helpers (DOM APIs only) */

const SVG_NS = 'http://www.w3.org/2000/svg';

export function asArr(v) {
  return Array.isArray(v) ? v : [];
}

export function asStr(v, fb = '') {
  return v === null || v === undefined ? fb : String(v);
}

export function asNum(v, fb = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
}

export function stableHash(str) {
  const s = asStr(str);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function appendChildSafe(parent, child) {
  if (!parent || child === null || child === undefined || child === false) return;
  if (Array.isArray(child)) {
    for (let i = 0; i < child.length; i++) appendChildSafe(parent, child[i]);
  } else if (typeof Node !== 'undefined' && child instanceof Node) {
    parent.appendChild(child);
  } else {
    parent.appendChild(document.createTextNode(String(child)));
  }
}

export function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class' || k === 'className') {
        node.className = v;
      } else if (k === 'text') {
        node.textContent = String(v);
      } else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          if (sv === null || sv === undefined || sv === false) continue;
          if (sk.startsWith('--')) node.style.setProperty(sk, String(sv));
          else node.style[sk] = sv;
        }
      } else if (k === 'dataset' && typeof v === 'object') {
        for (const [dk, dv] of Object.entries(v)) {
          if (dv === null || dv === undefined || dv === false) continue;
          node.dataset[dk] = String(dv);
        }
      } else if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else if (v === true) {
        node.setAttribute(k, '');
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  appendChildSafe(node, children);
  return node;
}

export function svgEl(tag, attrs, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      node.setAttribute(k, String(v));
    }
  }
  appendChildSafe(node, children);
  return node;
}

export function clearEl(node) {
  if (!node) return;
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function replaceChildrenSafe(node, ...children) {
  if (!node) return;
  clearEl(node);
  appendChildSafe(node, children);
}

export function bindImeEnter(inputEl, onSubmit) {
  if (!inputEl || typeof onSubmit !== 'function') return;
  inputEl.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (inputEl.tagName !== 'TEXTAREA' || !event.shiftKey)) {
      event.preventDefault();
      if (event.isComposing || event.keyCode === 229) return;
      onSubmit();
    }
  });
}
