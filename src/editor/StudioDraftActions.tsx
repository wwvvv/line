import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Icon } from '../components/Icon';
import type { StudioDocument } from './studioDocument';
import { parseStudioDraft, saveLocalDocument, serializeStudioDraft } from './studioDocument';

const MAX_IMPORT_BYTES = 1_800_000;

interface Props {
  document: StudioDocument;
  replaceDocument: (next: StudioDocument) => void;
  notify: (message: string) => void;
  onImported: () => void;
}

export function StudioDraftActions({ document, replaceDocument, notify, onImported }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<StudioDocument | null>(null);
  const [filename, setFilename] = useState('');

  function exportDraft() {
    try {
      const json = serializeStudioDraft(document);
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = 'line-local-story-' + new Date().toISOString().slice(0, 10) + '.json';
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify('本地草稿 JSON 已导出，不包含媒体文件；背景素材仅在原浏览器中可恢复。');
    } catch {
      notify('导出失败：草稿超过本地大小限制或浏览器不支持导出。');
    }
  }

  async function handleFile(file?: File) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES || file.size === 0 || !file.name.toLowerCase().endsWith('.json')) {
      notify('仅接受不超过 1.8 MB 的本地 JSON 草稿文件。');
      return;
    }
    try {
      const draft = parseStudioDraft(await file.text());
      if (!draft) { notify('导入失败：文件不是有效的 LINE 本地草稿结构。'); return; }
      setPending(draft);
      setFilename(file.name);
    } catch {
      notify('无法读取草稿文件；当前项目没有被替换。');
    }
  }

  return <>
    <button className="studio-history-button studio-draft-action" aria-label="导出本地草稿" title="下载本地草稿 JSON" onClick={exportDraft}>
      <Icon name="download" size={14}/>
    </button>
    <button className="studio-history-button studio-draft-action" aria-label="导入本地草稿" title="导入经过验证的本地 JSON 草稿" onClick={() => inputRef.current?.click()}>
      <Icon name="upload" size={14}/>
    </button>
    <input type="file" ref={inputRef} hidden accept="application/json,.json" data-testid="studio-draft-file"
      aria-label="选择本地草稿文件"
      onChange={event => { void handleFile(event.target.files?.[0]); event.currentTarget.value = ''; }} />
    <Dialog.Root open={pending !== null} onOpenChange={open => { if (!open) setPending(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="studio-variable-overlay" />
        <Dialog.Content className="studio-draft-import-dialog" aria-describedby="studio-draft-import-description">
          <Dialog.Title>导入本地草稿</Dialog.Title>
          <p id="studio-draft-import-description">即将从以下文件恢复作品草稿，替换当前编辑内容。操作会保留一次撤销记录，但建议先导出当前草稿作备份。</p>
          <p className="studio-draft-import-filename">{filename}</p>
          <div className="studio-draft-import-stats">
            <span>章节：{pending?.chapters.length ?? 0}</span>
            <span>变量：{pending?.variables.length ?? 0}</span>
            <span>角色：{pending?.characters.length ?? 0}</span>
          </div>
          <small>JSON 不包含媒体文件；跨浏览器恢复后，背景素材需重新选择。导入只处理本地草稿，不调用外部接口。</small>
          <footer>
            <button onClick={() => setPending(null)}>取消</button>
            <button className="primary" onClick={() => {
              if (!pending) return;
              replaceDocument(pending);
              saveLocalDocument(pending);
              setPending(null);
              onImported();
              notify('已恢复本地草稿，未修改原站项目。');
            }}>确认替换当前草稿</button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}
