import { documentName, useAllIngestedDocuments } from '@/api/documents';
import { topicPathLabel, useTopicTree } from '@/api/topics';
import type { TestDto } from '@/api/types';

/**
 * What a test was generated from, as text: its topics, then the documents picked on their own. A test stores every
 * document it covers, also those of its topics, so only documents outside its topics are named.
 */
export function useSourceLabel(): (test: TestDto) => string {
  const { data: tree } = useTopicTree();
  const byTopic = useAllIngestedDocuments();
  const byId = new Map([...(byTopic?.values() ?? [])].flat().map((d) => [d.id, d]));

  return (test) => {
    const topicIds = test.topicIds ?? [];
    const documentIds = test.documentIds ?? [];
    const documentNames = documentIds
      .map((id) => byId.get(id))
      .filter((d) => d != null)
      .filter((d) => !topicIds.includes(d.topicId!))
      .map(documentName);
    if (topicIds.length)
      return [...topicIds.map((id) => topicPathLabel(tree, id)), ...documentNames].join(', ');
    // Still loading, or some were deleted since.
    return documentNames.length === documentIds.length
      ? documentNames.join(', ')
      : `${documentIds.length} document${documentIds.length === 1 ? '' : 's'}`;
  };
}
