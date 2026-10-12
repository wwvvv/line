import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { nextId } from './model';
import type { VariableModel, VariableScope, VariableType } from './model';
import { isSafeVariableKey } from './variableIntegrity';

interface Props {
  open: boolean;
  values: VariableModel[];
  referenceCounts: Record<string, number>;
  onChange: (values: VariableModel[]) => void;
  onRenameKey: (id: string, key: string) => void;
  onDeleteVariable: (id: string) => void;
  onOpenChange: (next: boolean) => void;
}

export function VariableDialog({ open, values, referenceCounts, onChange, onRenameKey, onDeleteVariable, onOpenChange }: Props) {
  const [scope, setScope] = useState<VariableScope>('story');
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  useEffect(() => {
    if (!open) { setKeyDrafts({}); setConfirmDeleteId(null); }
  }, [open]);
  const current = values.filter(v => v.scope === scope);
  const update = (id: string, patch: Partial<VariableModel>) => onChange(values.map(v => v.id === id ? { ...v, ...patch } : v));
  function add() {
    let number = values.length + 1;
    const keys = new Set(values.map(v => v.key));
    while (keys.has('var_' + number)) number++;
    onChange([...values, { id: nextId('var'), name: '变量' + number, key: 'var_' + number, scope, type: 'boolean', value: 'false' }]);
  }
  function typeChanged(id: string, type: VariableType) {
    update(id, { type, value: type === 'boolean' ? 'false' : type === 'number' ? '0' : '' });
  }
  function keyError(id: string, value: string): string {
    if (!isSafeVariableKey(value)) return '请输入安全的英文标识符（字母或下划线开头，不能使用系统保留名称）。';
    if (values.some(v => v.id !== id && v.key === value)) return '这个 key 已被其他变量使用，所有作用域中必须唯一。';
    return '';
  }
  function finishKey(variable: VariableModel) {
    const nextKey = (keyDrafts[variable.id] ?? variable.key).trim();
    if (keyError(variable.id, nextKey)) return;
    if (nextKey !== variable.key) onRenameKey(variable.id, nextKey);
    setKeyDrafts(drafts => {
      const copy = { ...drafts };
      delete copy[variable.id];
      return copy;
    });
  }
  function deleteRequested(variable: VariableModel) {
    if ((referenceCounts[variable.key] ?? 0) > 0) setConfirmDeleteId(variable.id);
    else onDeleteVariable(variable.id);
  }

  return <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className="studio-variable-overlay" />
      <Dialog.Content className="studio-variable-dialog" aria-describedby="studio-variable-description">
        <header className="studio-variable-dialog-head">
          <Dialog.Title>变量设置</Dialog.Title>
          <Dialog.Close aria-label="关闭变量设置">×</Dialog.Close>
        </header>
        <div className="studio-variable-body">
          <div className="studio-variable-tabs-row">
            <div role="tablist" aria-label="变量作用域" className="studio-variable-tabs">
              {([['story', '剧情变量'], ['global', '全局变量']] as const).map(([value, label]) =>
                <button type="button" role="tab" aria-selected={scope === value} className={scope === value ? 'active' : ''} key={value} onClick={() => { setScope(value); setConfirmDeleteId(null); }}>
                  {label} <small>{values.filter(v => v.scope === value).length}</small>
                </button>)}
            </div>
            <button className="studio-var-add" type="button" onClick={add}>＋ 添加变量</button>
          </div>
          <p id="studio-variable-description" className="studio-var-description">
            这里管理整个作品的变量声明。变量可以在节点进入时更新，也能作为连接线的分支解锁条件；更改 key 将同步更新本地引用。
          </p>
          {current.length ? <div className="studio-variable-table">
            {current.map(v => {
              const draft = keyDrafts[v.id] ?? v.key;
              const error = keyError(v.id, draft);
              const references = referenceCounts[v.key] ?? 0;
              return <div className="studio-variable-record" key={v.id}>
                <label>显示名<input aria-label="变量名称" maxLength={120} value={v.name} onChange={e => update(v.id, { name: e.target.value })} /></label>
                <label>键 (key)
                  <input aria-label="变量键" maxLength={80} value={draft} aria-invalid={!!error}
                    onChange={e => setKeyDrafts(prev => ({ ...prev, [v.id]: e.target.value }))}
                    onBlur={() => finishKey(v)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                      if (e.key === 'Escape') setKeyDrafts(prev => {
                        const copy = { ...prev }; delete copy[v.id]; return copy;
                      });
                    }}/>
                </label>
                <label>类型<select aria-label="变量类型" value={v.type} onChange={e => typeChanged(v.id, e.target.value as VariableType)}>
                  <option value="boolean">布尔 (是/否)</option><option value="number">数值</option><option value="text">文本</option>
                </select></label>
                <label>初值{v.type === 'boolean' ?
                  <select aria-label="变量默认值" value={v.value} onChange={e => update(v.id, { value: e.target.value })}>
                    <option value="false">false (否)</option><option value="true">true (是)</option>
                  </select> :
                  <input aria-label="变量默认值" inputMode={v.type === 'number' ? 'decimal' : 'text'} value={v.value} onChange={e => update(v.id, { value: e.target.value })}/>}
                </label>
                <button className="studio-var-delete" aria-label={'移除变量 ' + v.name} title="删除变量" onClick={() => deleteRequested(v)}>×</button>
                {error && <small className="studio-var-error">{error} 修改未应用。</small>}
                {references > 0 && <small className="studio-var-references">被 {references} 条条件／动作引用</small>}
                {confirmDeleteId === v.id && <div className="studio-var-confirm" role="alert">
                  <p>此变量被引用 {references} 次。删除后，相关操作会移除，受保护的分支会保持锁定而不是意外开放。</p>
                  <button onClick={() => setConfirmDeleteId(null)}>取消删除</button>
                  <button className="destructive" onClick={() => { onDeleteVariable(v.id); setConfirmDeleteId(null); }}>确认删除变量及引用</button>
                </div>}
              </div>;
            })}
          </div> : <div className="studio-vars-empty">还没有变量，点击右上角「添加变量」开始。</div>}
          <div className="studio-var-help">
            <strong>ⓘ 如何使用</strong>
            <p>在此定义变量的名称、类型和初值。选择节点后可设置进入时动作；连接线可编辑解锁条件和通过时效果。</p>
            <p>本地试玩会根据变量值判断分支；条件未填写完整时分支仍锁定。</p>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
