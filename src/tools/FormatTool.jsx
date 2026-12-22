import { useEffect, useMemo, useRef, useState } from 'react';
import Panel from '../ui/Panel.jsx';
import { PrettyJson, useFolds } from '../ui/PrettyJson.jsx';
import SearchBox from '../ui/SearchBox.jsx';
import { useText } from '../textStore.js';
import { jsonLines, linesText } from '../tools.js';

// JSON Format: Postman-style pretty view with colours, line numbers and folding.
export default function FormatTool({ hidden }) {
  const input = useText('fmt-in');
  const [src, setSrc] = useState(input);
  const [indentSel, setIndentSel] = useState('2');
  const [sort, setSort] = useState(false);
  const [panelErr, setPanelErr] = useState('');
  const section = useRef(null);
  useEffect(() => {
    setPanelErr('');
    const t = setTimeout(() => setSrc(input), 150);
    return () => clearTimeout(t);
  }, [input]);

  const indent = indentSel === 'tab' ? '\t' : Number(indentSel);
  // Invalid JSON renders nothing: the input panel's status bar shows the parse error with its line and column.
  const value = useMemo(() => {
    const s = src.trim();
    try { return s ? { v: JSON.parse(s) } : null; } catch { return null; }
  }, [src]);
  const lines = useMemo(() => (value ? jsonLines(value.v, indent, sort) : []), [value, indent, sort]);
  const text = useMemo(() => linesText(lines, indent), [lines, indent]);
  const { collapsed, setCollapsed, onFold } = useFolds(lines);
  // Keep the root open so the top-level keys stay visible, as Postman does.
  const nested = useMemo(() => lines.flatMap((l, i) => (l.end != null && l.depth > 0 ? [i] : [])), [lines]);

  return (
    <section data-tab="format" hidden={hidden} ref={section}>
      <p className="desc">Pretty-print JSON with colours, line numbers and folding, like Postman.</p>
      <div className="toolbar">
        <label className="inline">Indent
          <select id="fmt-indent" value={indentSel} onChange={e => setIndentSel(e.target.value)}>
            <option value="2">2 spaces</option><option value="4">4 spaces</option><option value="tab">Tab</option>
          </select>
        </label>
        <label className="inline"><input type="checkbox" id="fmt-sort" checked={sort} onChange={e => setSort(e.target.checked)} /> Sort keys A→Z</label>
        <button id="fmt-expand" type="button" disabled={!lines.length} onClick={() => setCollapsed(new Set())}>Expand all</button>
        <button id="fmt-collapse" type="button" disabled={!nested.length} onClick={() => setCollapsed(new Set(nested))}>Collapse all</button>
        <SearchBox sectionRef={section} version={lines} hidden={hidden} />
      </div>
      <div className="io">
        <Panel id="fmt-in" label="JSON" ext="json" tab="format" className="in" onErr={setPanelErr} />
        <Panel id="fmt-out" label="Pretty" labelId="fmt-out-label" ext="json" tab="format" value={text}>
          <PrettyJson id="fmt-out" labelId="fmt-out-label" lines={lines} indent={indent} collapsed={collapsed} onFold={onFold} />
        </Panel>
      </div>
      <p className="err" role="alert">{panelErr}</p>
    </section>
  );
}
