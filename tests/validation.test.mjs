import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAttachments, MAX_DOCUMENT_BYTES, MAX_IMAGE_BYTES, isValidPhone, isValidCode } from '../src/validation.mjs';

test('valid local attachments', () => assert.equal(validateAttachments([{ name: 'story.md', size: 100 }, { name: 'cover.webp', size: 500 }]), null));
test('observed document extensions are accepted without execution', () => {
  for (const extension of ['markdown', 'htm', 'csv', 'xls', 'storyline']) assert.equal(validateAttachments([{ name: `document.${extension}`, size: 100 }]), null);
});
test('uppercase extensions are normalized', () => assert.equal(validateAttachments([{ name: 'STORY.MD', size: 100 }]), null));
test('double extensions do not bypass validation', () => assert.match(validateAttachments([{ name: 'picture.png.exe', size: 100 }]), /不支持/));
test('six-attachment limit', () => assert.match(validateAttachments(Array.from({ length: 7 }, () => ({ name: 'x.txt', size: 1 }))), /6/));
test('document budget is aggregate', () => assert.match(validateAttachments([{ name: 'a.md', size: MAX_DOCUMENT_BYTES }, { name: 'b.docx', size: 1 }]), /5MB/));
test('unsupported executable rejected', () => assert.match(validateAttachments([{ name: 'image.exe', size: 1 }]), /不支持/));
test('SVG is not executed or accepted', () => assert.match(validateAttachments([{ name: 'x.svg', size: 1 }]), /不支持/));
test('invalid byte size rejected', () => assert.equal(validateAttachments([{ name: 'a.txt', size: -1 }]), '文件大小无效'));
test('oversized local image rejected', () => assert.match(validateAttachments([{ name: 'a.png', size: MAX_IMAGE_BYTES + 1 }]), /20MB/));
test('phone validation', () => { assert.equal(isValidPhone('13800000000'), true); assert.equal(isValidPhone('123'), false); });
test('code validation', () => { assert.equal(isValidCode('123456'), true); assert.equal(isValidCode('12345x'), false); });
