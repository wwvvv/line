import type { VariableModel, VariableOperation } from './model';

export function VariableOperationEditor({ operations, variables, onChange, title }: {
  operations: VariableOperation[];
  variables: VariableModel[];
  onChange: (next: VariableOperation[]) => void;
  title: string;
}) {
  function update(index: number, patch: Partial<VariableOperation>) {
    onChange(operations.map((v,i) => i === index ? { ...v, ...patch } : v));
  }
  function add() {
    const definition = variables.find(v => v.key && /^[A-Za-z_][A-Za-z0-9_]*$/.test(v.key));
    if (!definition) return;
    onChange([...operations, { variableKey: definition.key, operator: 'set', value: definition.type === 'boolean' ? 'true' : definition.type === 'number' ? '1' : '' }]);
  }
  return <section className="studio-operation-editor">
    <div className="studio-field-heading"><strong>{title}（{operations.length}）</strong><button type="button" onClick={add} disabled={!variables.length} aria-label={'添加' + title}>＋ 添加效果</button></div>
    {operations.map((operation, i) => {
      const variable = variables.find(v => v.key === operation.variableKey);
      return <div className="studio-operation-row" key={i}>
        <select aria-label={title + '变量 ' + (i+1)} value={operation.variableKey} onChange={e => {
          const next = variables.find(v => v.key === e.target.value);
          update(i, { variableKey: e.target.value, operator: 'set', value: next?.type === 'boolean' ? 'true' : next?.type === 'number' ? '1' : '' });
        }}>
          <option value="">选择变量</option>{variables.map(v => <option value={v.key} key={v.id}>{v.name} ({v.key})</option>)}
        </select>
        <div>
          <select aria-label={title + '操作 ' + (i+1)} value={operation.operator} onChange={e => update(i, { operator: e.target.value as VariableOperation['operator'] })}>
            <option value="set">设为</option>
            {variable?.type === 'number' && <><option value="add">增加</option><option value="subtract">减少</option></>}
            {variable?.type === 'boolean' && <option value="toggle">取反</option>}
          </select>
          {operation.operator === 'toggle' ? <span className="studio-operation-help">切换 true/false</span> :
            variable?.type === 'boolean' ? <select aria-label={title + '数值 ' + (i+1)} value={operation.value} onChange={e => update(i, { value: e.target.value })}>
              <option value="true">true</option><option value="false">false</option>
            </select> : <input aria-label={title + '数值 ' + (i+1)} value={operation.value} onChange={e => update(i, { value: e.target.value })} inputMode={variable?.type === 'number' ? 'decimal' : 'text'} />}
          <button type="button" aria-label={title + '删除 ' + (i+1)} onClick={() => onChange(operations.filter((_x,index) => index !== i))}>×</button>
        </div>
      </div>;
    })}
    {!variables.length && <small>尚未声明变量，请先到「变量设置」创建。</small>}
  </section>;
}
