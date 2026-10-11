export const MAX_FILES = 6;
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const ATTACHMENT_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,.txt,.md,.markdown,.html,.htm,.docx,.csv,.xlsx,.xls,.storyline';
const documents = new Set(['txt', 'md', 'markdown', 'docx', 'html', 'htm', 'csv', 'xlsx', 'xls', 'storyline']);
const images = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

/** Validate local attachments only; never execute or upload their contents. */
export function validateAttachments(files) {
  if (files.length > MAX_FILES) return '最多添加 6 个附件';
  let documentBytes = 0;
  for (const file of files) {
    const ext = String(file.name).split('.').pop().toLowerCase();
    if (!documents.has(ext) && !images.has(ext)) return `不支持的文件格式：${file.name}`;
    if (!Number.isFinite(file.size) || file.size < 0) return '文件大小无效';
    if (documents.has(ext)) documentBytes += file.size;
    if (images.has(ext) && file.size > MAX_IMAGE_BYTES) return '本地预览中的单张图片上限为 20MB';
  }
  if (documentBytes > MAX_DOCUMENT_BYTES) return '文档附件合计不能超过 5MB';
  return null;
}
export function isValidPhone(phone) { return /^1[3-9]\d{9}$/.test(phone); }
export function isValidCode(code) { return /^\d{6}$/.test(code); }
