import type { StoryEdgeData, VariableOperation } from './model';
import type { StudioDocument } from './studioDocument';

export const VARIABLE_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]{0,79}$/;
export function isSafeVariableKey(key: string): boolean {
  return VARIABLE_KEY_PATTERN.test(key) && !['__proto__', 'constructor', 'prototype'].includes(key);
}

/** The key is a stable local identifier, shared across both variable scopes. */
export function isValidVariableKey(doc: StudioDocument, variableId: string, key: string): boolean {
  return isSafeVariableKey(key) && !doc.variables.some(item => item.id !== variableId && item.key === key);
}

export function variableReferenceCount(doc: StudioDocument, key: string): number {
  if (!key) return 0;
  let count = 0;
  const countOps = (ops: VariableOperation[] | undefined) => {
    for (const op of ops || []) if (op.variableKey === key) count++;
  };
  for (const chapter of doc.chapters) {
    for (const node of chapter.nodes) {
      countOps(node.data.entryActions);
      countOps(node.data.choiceActions);
      for (const button of node.data.functionButtons) countOps(button.operations);
      for (const counter of node.data.functionStage?.counters || []) {
        if (counter.variableKey === key) count++;
      }
    }
    for (const edge of chapter.edges) {
      const data = edge.data as StoryEdgeData | undefined;
      if (data?.condition?.variableKey === key) count++;
      countOps(data?.operations);
    }
  }
  return count;
}

function rewriteOperations(ops: VariableOperation[] | undefined, from: string, to: string | null): VariableOperation[] {
  return (ops || []).flatMap(op => {
    if (op.variableKey !== from) return [op];
    return to === null ? [] : [{ ...op, variableKey: to }];
  });
}

/** All dependent references change atomically with the variable key, making undo/redo safe. */
export function renameVariableKey(doc: StudioDocument, variableId: string, nextKey: string): StudioDocument {
  const variable = doc.variables.find(v => v.id === variableId);
  if (!variable || variable.key === nextKey || !isValidVariableKey(doc, variableId, nextKey)) return doc;
  const oldKey = variable.key;
  return {
    ...doc,
    variables: doc.variables.map(v => v.id === variableId ? { ...v, key: nextKey } : v),
    chapters: doc.chapters.map(ch => ({
      ...ch,
      nodes: ch.nodes.map(node => ({
        ...node,
        data: {
          ...node.data,
          entryActions: rewriteOperations(node.data.entryActions, oldKey, nextKey),
          choiceActions: rewriteOperations(node.data.choiceActions, oldKey, nextKey),
          functionButtons: node.data.functionButtons.map(button => ({
            ...button,
            operations: rewriteOperations(button.operations, oldKey, nextKey),
          })),
          ...(node.data.functionStage ? { functionStage: {
            ...node.data.functionStage,
            counters: node.data.functionStage.counters.map(counter => counter.variableKey === oldKey ?
              { ...counter, variableKey: nextKey } : counter),
          } } : {}),
        },
      })),
      edges: ch.edges.map(edge => {
        if (!edge.data) return edge;
        const data = edge.data as StoryEdgeData;
        return {
          ...edge,
          data: {
            ...data,
            ...(data.condition?.variableKey === oldKey ?
              { condition: { ...data.condition, variableKey: nextKey } } : {}),
            operations: rewriteOperations(data.operations, oldKey, nextKey),
          },
        };
      }),
    })),
  };
}

/**
 * Deleting a referenced variable never silently unlocks a protected connection.
 * A dependent condition remains present but incomplete (variableKey=''), so runtime
 * treats that branch as locked until explicitly repaired by the author.
 */
export function deleteVariableAndReferences(doc: StudioDocument, variableId: string): StudioDocument {
  const variable = doc.variables.find(v => v.id === variableId);
  if (!variable) return doc;
  const key = variable.key;
  return {
    ...doc,
    variables: doc.variables.filter(v => v.id !== variableId),
    chapters: doc.chapters.map(ch => ({
      ...ch,
      nodes: ch.nodes.map(node => ({
        ...node,
        data: {
          ...node.data,
          entryActions: rewriteOperations(node.data.entryActions, key, null),
          choiceActions: rewriteOperations(node.data.choiceActions, key, null),
          functionButtons: node.data.functionButtons.map(button => ({
            ...button,
            operations: rewriteOperations(button.operations, key, null),
          })),
          ...(node.data.functionStage ? { functionStage: {
            ...node.data.functionStage,
            counters: node.data.functionStage.counters.map(counter => counter.variableKey === key ?
              { ...counter, variableKey: '' } : counter),
          } } : {}),
        },
      })),
      edges: ch.edges.map(edge => {
        if (!edge.data) return edge;
        const data = edge.data as StoryEdgeData;
        return {
          ...edge,
          data: {
            ...data,
            ...(data.condition?.variableKey === key ?
              { condition: { ...data.condition, variableKey: '' } } : {}),
            operations: rewriteOperations(data.operations, key, null),
          },
        };
      }),
    })),
  };
}
