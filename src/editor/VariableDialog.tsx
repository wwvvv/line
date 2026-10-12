import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { nextId } from './model';
import type { VariableModel, VariableScope, VariableType } from './model';

interface Props {
  open: boolean;
  values: VariableModel[];
  onChange: (values: VariableModel[]) => void;
  onOpenChange: (next: boolean) => void;
}

export function VariableDialog({ open, values, onChange, onOpenChange }: Props) {
  const [scope, setScope] = useState<VariableScope>('story');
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
              {([['story', '剧情变量'], ['global', '全局变量']] as const).map(([value, label]) => <button type="button" role="tab" aria-selected={scope === value} className={scope === value ? 'active' : ''} key={value} onClick={() => setScope(value)}>{label} <small>{values.filter(v => v.scope === value).length}</small></button>)}
            </div>
            <button className="studio-var-add" type="button" onClick={add}>＋ 添加变量</button>
          </div>
          <p id="studio-variable-description" className="studio-var-description">这里管理整个作品的变量声明。变量可在节点进入时更新，也能作为连接线的分支解锁条件；本地演示不会修改原站数据。</p>
          {current.length ? <div className="studio-variable-table">
            {current.map(v => {
              const duplicate = Boolean(v.key) && values.some(other => other.id !== v.id && other.key === v.key);
              const invalid = !/^[A-Za-z_][A-Za-z0-9_]{0,79}$/.test(v.key);
              return <div className="studio-variable-record" key={v.id}>
                <label>显示名<input aria-label="变量名称" maxLength={120} value={v.name} onChange={e => update(v.id, { name: e.target.value })} /></label>
                <label>键 (key)<input aria-label="变量键" maxLength={80} value={v.key} onChange={e => update(v.id, { key: e.target.value })} aria-invalid={duplicate || invalid} /></label>
                <label>类型<select aria-label="变量类型" value={v.type} onChange={e => typeChanged(v.id, e.target.value as VariableType)}>
                  <option value="boolean">布尔 (是/否)</option><option value="number">数值</option><option value="text">文本</option>
                </select></label>
                <label>初值{v.type === 'boolean' ?
                  <select aria-label="变量默认值" value={v.value} onChange={e => update(v.id, { value: e.target.value })}><option value="false">false (否)</option><option value="true">true (是)</option></select> :
                  <input aria-label="变量默认值" inputMode={v.type === 'number' ? 'decimal' : 'text'} value={v.value} onChange={e => update(v.id, { value: e.target.value })} />}
                </label>
                <button className="studio-var-delete" aria-label={'移除变量 ' + v.name} title="删除变量" onClick={() => onChange(values.filter(x => x.id !== v.id))}>♜</button>
                {(duplicate || invalid) && <small className="studio-var-error">键必须为唯一的英文标识符（字母或下划线开头）</small>}
              </div>;
            })}
          </div> : <div className="studio-vars-empty">还没有变量，点击右上角「添加变量」开始。</div>}
          <div className="studio-var-help">
            <strong>ⓘ 如何使用</strong>
            <p>在此定义变量的名称、类型和初值。选择节点后可设置进入时动作；选中画布中的连接线可编辑解锁条件和通过时效果。</p>
            <p>本地游戏预览会根据当前数值判断分支；不能满足的分支显示锁定状态。</p>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
