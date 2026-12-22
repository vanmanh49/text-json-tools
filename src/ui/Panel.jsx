import { useEffect, useLayoutEffect, useRef } from 'react';
import { IconButton, flash } from './IconButton.jsx';
import { StatusBar } from './StatusBar.jsx';
import { SAMPLES } from '../samples.js';
import { formatSize } from '../tools.js';
import { PRIVATE_IDS, textStore, useText } from '../textStore.js';
import { setText } from '../setText.js';

const MAX_DROP = 25 * 1024 * 1024; // larger files make the tools and the page sluggish
const SEND_TO = [ // [label, tab, textarea id]
  ['Format', 'format', 'fmt-in'],
  ['Minify', 'minify', 'min-in'],
  ['Text → JSON', 'text-to-json', 't2j-in'],
  ['JSON → Text', 'json-to-text', 'j2t-in'],
  ['HTML Format', 'html', 'html-in'],
  ['Compare (left)', 'compare', 'left'],
  ['Compare (right)', 'compare', 'right'],
  ['JSON Query', 'query', 'query-in'],
  ['JSON ⇄ CSV', 'csv', 'csv-in'],
  ['JSON → TypeScript', 'ts', 'ts-in'],
  ['YAML ⇄ JSON', 'yaml', 'yaml-in'],
  ['Line Tools', 'lines', 'lines-in'],
  ['Regex Tester', 'regex', 're-in'],
  ['Encode / Decode', 'encode', 'enc-in'],
  ['Hash', 'hash', 'hash-in'],
  ['QR Code', 'qr', 'qr-in'],
];

// Drop target for files: highlights while a file is dragged over it and passes the first dropped file on.
export const fileDrop = onFile => ({
  onDragOver: e => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();
    e.currentTarget.classList.add('dropping');
  },
  onDragLeave: e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('dropping'); },
  onDrop: e => {
    e.currentTarget.classList.remove('dropping');
    const file = e.dataTransfer.files[0];
    if (!file) return;
    e.preventDefault();
    onFile(file);
  },
});

// shortcut: no line numbers above 2 MB, where the gutter's copy of the text doubles layout work; measure before raising it.
const MAX_GUTTER = 2 * 1024 * 1024;

// Line numbers for the textarea just before it. Each row holds its line's text, invisible, at the textarea's
// text width, so a wrapped line gets a row as tall as it and its number sits on its first row.
function Gutter({ text }) {
  const g = useRef(null);
  const off = !text || text.length > MAX_GUTTER;
  useLayoutEffect(() => {
    const el = g.current;
    if (off) { el.replaceChildren(); return; }
    const lines = text.split('\n'), rows = el.children;
    while (rows.length > lines.length) el.lastChild.remove();
    lines.forEach((line, i) => {
      // Only changed rows are touched, so typing in a long text stays cheap.
      let row = rows[i];
      if (!row) { row = el.appendChild(document.createElement('div')); row.dataset.n = i + 1; }
      if (row.textContent !== line) row.textContent = line;
    });
    el.style.setProperty('--gw', `calc(${String(lines.length).length}ch + 18px)`);
    el.scrollTop = el.previousElementSibling.scrollTop;
  }, [text, off]);
  useEffect(() => {
    const el = g.current, t = el.previousElementSibling;
    const sync = () => { el.scrollTop = t.scrollTop; };
    t.addEventListener('scroll', sync);
    // The rows wrap at the textarea's text width: its clientWidth (no scrollbar) less its padding.
    const ro = typeof ResizeObserver === 'function' && new ResizeObserver(() => {
      const cs = getComputedStyle(t);
      el.style.setProperty('--w', `${t.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)}px`);
      sync();
    });
    if (ro) ro.observe(t);
    return () => { t.removeEventListener('scroll', sync); if (ro) ro.disconnect(); };
  }, []);
  return <div className="gutter" ref={g} aria-hidden="true" hidden={off} />;
}

function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// Editable: text lives in the store (`id`). Read-only or with `children` (Pretty view): `value` is the text.
// useAsInput: a read-only panel's button that moves its text into that textarea id (chaining, e.g. Line Tools).
export default function Panel({ id, label, labelId, ext, tab, readOnly, value, className, onErr, useAsInput, sample: sampleFor, children }) {
  const stored = useText(id);
  const ta = useRef(null);
  const editable = !readOnly && !children;
  const text = editable ? stored : value ?? '';
  const name = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.${ext}`; // e.g. one-line-json.json, hash-hex.txt
  const sample = editable && (sampleFor ?? SAMPLES[id]); // a tool may pass its own, e.g. CSV in CSV → JSON mode

  const copy = async e => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(text); flash(b, 'Copied'); } catch { flash(b, 'Copy failed'); }
  };
  const paste = async () => {
    try { setText(id, await navigator.clipboard.readText()); }
    catch { onErr?.('The browser blocked clipboard access. Click the box and press Ctrl+V (⌘V on Mac).'); }
  };
  const trySample = () => {
    if (typeof sample === 'string') return setText(id, sample);
    setText('left', sample.left);
    setText('right', sample.right);
    ta.current?.focus();
  };
  const sendTo = e => {
    const [target, targetId] = e.target.value.split('|');
    e.target.selectedIndex = 0;
    if (!targetId) return;
    textStore.set(targetId, text);
    const focus = () => requestAnimationFrame(() => document.getElementById(targetId)?.focus());
    if (location.hash === '#' + target) return focus(); // no hashchange will fire
    addEventListener('hashchange', focus, { once: true }); // focus after the tab is shown, not before
    location.hash = '#' + target;
  };

  const drop = fileDrop(async file => {
    if (file.size > MAX_DROP) { onErr?.(`${file.name} is ${formatSize(file.size)}. Files up to ${formatSize(MAX_DROP)} can be opened here.`); return; }
    try { setText(id, await file.text()); onErr?.(''); }
    catch { onErr?.(`${file.name} could not be read as text.`); }
  });

  const empty = !text;
  return (
    <div className="panel">
      <div className="panel-head">
        {children ? <span id={labelId}>{label}</span> : <label htmlFor={id}>{label}</label>}
        <div className="tools">
          {!editable && (
            <select className="send-to" aria-label="Send this result to another tool" disabled={empty} onChange={sendTo}>
              <option>Send to…</option>
              {SEND_TO.filter(([, t]) => t !== tab).map(([l, t, i]) => <option key={l} value={`${t}|${i}`}>{l}</option>)}
            </select>
          )}
          {useAsInput && !editable && <IconButton icon="use-input" label="Use as input" disabled={empty} onClick={() => setText(useAsInput, text)} />}
          <IconButton icon="copy" label="Copy" disabled={empty} onClick={copy} />
          {editable && <IconButton icon="paste" label="Paste" onClick={paste} />}
          {editable && <IconButton icon="clear" label="Clear" disabled={empty} onClick={() => setText(id, '')} />}
          <IconButton icon="download" label="Download" disabled={empty} onClick={() => download(text, name)} />
        </div>
      </div>
      <div className="editor" {...(editable ? drop : {})}>
        <div className="hl" />
        {children ?? (
          <textarea id={id} className={className} ref={ta} spellCheck={false} readOnly={readOnly} value={text} data-private={PRIVATE_IDS.has(id) || undefined}
            onChange={editable ? e => textStore.set(id, e.target.value) : undefined} />
        )}
        {!children && <Gutter text={text} />}
        <div className="empty" hidden={!empty}>
          {editable ? (
            <>
              <div className="empty-actions">
                <IconButton icon="paste" label="Paste" className="primary" onClick={paste} />
                {sample && <IconButton icon="sample" label="Try a sample" onClick={trySample} />}
              </div>
              <p className="empty-hint">or drop a file here</p>
            </>
          ) : <p className="empty-hint">The result appears here as you type.</p>}
        </div>
      </div>
      <StatusBar id={id} text={text} isJson={ext === 'json'} editable={editable} taRef={ta} onErr={onErr} />
    </div>
  );
}
