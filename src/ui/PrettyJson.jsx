import { memo, useCallback, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';

const NONE = new Set();

// Items are line indexes (leaves) or { i, end, kids } for an object/array spanning lines i..end.
function tree(lines, i = 0, stop = lines.length) {
  const out = [];
  while (i < stop) {
    const end = lines[i].end;
    if (end == null) out.push(i++);
    else { out.push({ i, end, kids: tree(lines, i + 1, end) }); i = end + 1; }
  }
  return out;
}

// Memoised, so a fold toggle re-renders the nodes but not every leaf line.
const Line = memo(function Line({ l, i, shut, close, onFold }) {
  const fold = shut !== undefined;
  const noun = l.kind === '{' ? (l.count === 1 ? 'key' : 'keys') : (l.count === 1 ? 'item' : 'items');
  return (
    <div className="line" style={{ '--d': l.depth }}>
      <span className="ln">{i + 1}</span>
      {fold
        ? <button type="button" className="fold" aria-expanded={!shut} aria-label={`Fold line ${i + 1}`} onClick={() => onFold(i)}>{shut ? '▸' : '▾'}</button>
        : <span className="fold-pad" />}
      <span className="code">
        {l.parts.map(([cls, text], k) => <span key={k} className={cls}>{text}</span>)}
        {fold && <span className="summary"><span className="punc">{'…' + close}</span><span className="hint">{` ${l.count} ${noun}`}</span></span>}
      </span>
    </div>
  );
});

// shortcut: renders every line into the DOM; fine to tens of thousands of lines, virtualize if users paste far bigger payloads.
function Rows({ items, lines, collapsed, onFold }) {
  return items.map(it => {
    if (typeof it === 'number') return <Line key={it} l={lines[it]} i={it} />;
    const shut = collapsed.has(it.i);
    return (
      <div key={it.i} className={shut ? 'node collapsed' : 'node'} data-i={it.i}>
        <Line l={lines[it.i]} i={it.i} shut={shut} close={lines[it.end].parts.map(p => p[1]).join('')} onFold={onFold} />
        <div className="kids"><Rows items={it.kids} lines={lines} collapsed={collapsed} onFold={onFold} /></div>
        <Line l={lines[it.end]} i={it.end} />
      </div>
    );
  });
}

// The folded lines (indexes of opening lines), reset when the lines change.
export function useFolds(lines) {
  const [collapsed, setCollapsed] = useState(NONE);
  const [prevLines, setPrevLines] = useState(lines);
  if (prevLines !== lines) { setPrevLines(lines); setCollapsed(NONE); }
  // flushSync: the search clicks .fold and scrolls to the match straight after, so the DOM must already be open.
  const onFold = useCallback(i => flushSync(() => setCollapsed(c => {
    const n = new Set(c);
    if (!n.delete(i)) n.add(i);
    return n;
  })), []);
  return { collapsed, setCollapsed, onFold };
}

// Postman-style view of `jsonLines` output: colours, line numbers and folding.
export function PrettyJson({ id, labelId, lines, indent = 2, collapsed, onFold }) {
  const items = useMemo(() => tree(lines), [lines]);
  // Memoised so keystrokes (which re-render the tool before its debounce) don't re-walk the whole tree.
  const rows = useMemo(() => <Rows items={items} lines={lines} collapsed={collapsed} onFold={onFold} />, [items, lines, collapsed, onFold]);
  return (
    <div id={id} className="pretty" role="region" aria-labelledby={labelId} tabIndex={0}
      style={{ '--indent': (indent === '\t' ? 4 : indent) + 'ch' }}>
      {rows}
    </div>
  );
}
