import type { DocumentDto, TopicNode } from '@/api/types';

/** What a test is generated from. A topic stands for its whole subtree; the documents are added to the topics. */
export interface SourceSelection {
  topicIds: number[];
  documentIds: number[];
}

/** Ingested documents by topic id (a topic's own documents only). */
export type DocumentsByTopic = Map<number, DocumentDto[]>;

const ownIds = (node: TopicNode, documents: DocumentsByTopic) =>
  (documents.get(node.id) ?? []).map((d) => d.id!);

/** The documents of a topic and all its sub-topics. */
export const subtreeDocumentIds = (node: TopicNode, documents: DocumentsByTopic): number[] => [
  ...ownIds(node, documents),
  ...node.children.flatMap((child) => subtreeDocumentIds(child, documents)),
];

const subtreeTopicIds = (node: TopicNode): number[] => [node.id, ...node.children.flatMap(subtreeTopicIds)];

/** Every document the selection covers, directly or through a topic. */
export function coveredDocumentIds(
  selection: SourceSelection,
  topics: Map<number, TopicNode>,
  documents: DocumentsByTopic,
): Set<number> {
  const covered = new Set(selection.documentIds);
  for (const id of selection.topicIds) {
    const node = topics.get(id);
    if (node) subtreeDocumentIds(node, documents).forEach((docId) => covered.add(docId));
  }
  return covered;
}

/** Adds a whole topic. Whatever was selected inside it is now part of it. */
export function addTopic(
  selection: SourceSelection,
  node: TopicNode,
  documents: DocumentsByTopic,
): SourceSelection {
  const topicIds = new Set(subtreeTopicIds(node));
  const documentIds = new Set(subtreeDocumentIds(node, documents));
  return {
    topicIds: [...selection.topicIds.filter((id) => !topicIds.has(id)), node.id],
    documentIds: selection.documentIds.filter((id) => !documentIds.has(id)),
  };
}

export function addDocuments(
  selection: SourceSelection,
  ids: number[],
  covered: Set<number>,
): SourceSelection {
  return { ...selection, documentIds: [...selection.documentIds, ...ids.filter((id) => !covered.has(id))] };
}

/** Removes documents. A selected topic that contains one of them is replaced by the rest of that topic. */
export function removeDocuments(
  selection: SourceSelection,
  ids: number[],
  topics: Map<number, TopicNode>,
  documents: DocumentsByTopic,
): SourceSelection {
  const removed = new Set(ids);
  const topicIds: number[] = [];
  const documentIds = selection.documentIds.filter((id) => !removed.has(id));

  const keepRest = (node: TopicNode) => {
    const all = subtreeDocumentIds(node, documents);
    if (all.length === 0) return;
    if (!all.some((id) => removed.has(id))) {
      topicIds.push(node.id);
      return;
    }
    documentIds.push(...ownIds(node, documents).filter((id) => !removed.has(id)));
    node.children.forEach(keepRest);
  };
  for (const id of selection.topicIds) {
    const node = topics.get(id);
    if (node) keepRest(node);
  }
  return { topicIds, documentIds };
}
