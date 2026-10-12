import type { Edge } from '@xyflow/react';
import { VariableOperationEditor } from './VariableOperationEditor';
import type { BranchCondition, ConditionOperator, StoryEdgeData, StudioNode, VariableModel } from './model';

export function EdgeInspector({ edge, nodes, variables, onChange, onClose, onDelete }: {
  edge: Edge;
  nodes: StudioNode[];
  variables: VariableModel[];
  onChange: (patch: Partial<StoryEdgeData>) => void;
  onClose: () => void;
  onDelete: () => void;
}) {
  const data = (edge.data || {}) as StoryEdgeData;
  const condition = data.condition;
  const variable = variables.find(v => v.key === condition?.variableKey);
  const target = nodes.find(v => v.id === edge.target);
  const source = nodes.find(v => v.id === edge.source);
  function setCondition(patch: Partial<BranchCondition>) {
    onChange({ condition: { variableKey: '', operator: 'eq', value: '', ...condition, ...patch } });
  }
  return <aside className="studio-inspector studio-edge-inspector" data-testid="studio-edge-inspector" aria-label="连接线属性">
    <header className="studio-inspector-head">
      <strong>连接线设置</strong>
      <button aria-label="关闭连接线属性" onClick={onClose}>×</button>
    </header>
    <div className="studio-inspector-content">
      <div className="studio-edge-route"><span>{source?.data.title || '源节点'}</span><strong>→</strong><span>{target?.data.title || '目标节点'}</span></div>
      <label className="studio-field"><span>分支文案</span><input aria-label="分支文案" placeholder={target?.data.title || '前往下一节点'} maxLength={120} value={data.label ?? ''} onChange={e => onChange({ label: e.target.value })}/></label>
      <div className="studio-edge-conditions">
        <div className="studio-field-heading"><strong>解锁条件</strong>{condition && <button onClick={() => onChange({ condition: undefined })}>清除条件</button>}</div>
        {!condition ? <button className="studio-add-muted" disabled={!variables.length} onClick={() => setCondition({ variableKey: variables[0].key, value: variables[0].type === 'boolean' ? 'true' : variables[0].type === 'number' ? '1' : '' })}>＋ 添加条件</button> : <>
          <label className="studio-field"><span>变量</span><select aria-label="条件变量" value={condition.variableKey} onChange={e => {
            const v = variables.find(item => item.key === e.target.value);
            setCondition({ variableKey: e.target.value, operator: 'eq', value: v?.type === 'boolean' ? 'true' : v?.type === 'number' ? '1' : '' });
          }}><option value="">选择变量</option>{variables.map(v => <option key={v.id} value={v.key}>{v.name} ({v.key})</option>)}</select></label>
          <label className="studio-field"><span>比较方式</span><select aria-label="条件比较方式" value={condition.operator} onChange={e => setCondition({ operator: e.target.value as ConditionOperator })}>
            <option value="eq">等于 (=)</option><option value="ne">不等于 (≠)</option>
            {variable?.type === 'number' && <><option value="gt">大于 (&gt;)</option><option value="gte">大于等于 (≥)</option><option value="lt">小于 (&lt;)</option><option value="lte">小于等于 (≤)</option></>}
          </select></label>
          <label className="studio-field"><span>目标数值</span>{variable?.type === 'boolean' ?
            <select aria-label="条件值" value={condition.value} onChange={e => setCondition({ value: e.target.value })}><option value="true">true (是)</option><option value="false">false (否)</option></select> :
            <input aria-label="条件值" value={condition.value} inputMode={variable?.type === 'number' ? 'decimal' : 'text'} onChange={e => setCondition({ value: e.target.value })}/>}
          </label>
          <small>该条件不满足时，预览中的分支会显示锁定状态。</small>
        </>}
        {!variables.length && <small>先在「变量设置」中添加变量，才能设置解锁条件。</small>}
      </div>
      <VariableOperationEditor title="通过时效果" variables={variables} operations={data.operations || []} onChange={operations => onChange({ operations })}/>
      <button className="studio-inspector-delete" onClick={onDelete}>删除连接线</button>
      <p className="studio-note">仅在独立本地预览中按条件判断，不调用原站服务。</p>
    </div>
  </aside>;
}
