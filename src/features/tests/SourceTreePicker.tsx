import {
  ActionIcon,
  Badge,
  Box,
  Button,
  Checkbox,
  Combobox,
  Group,
  Loader,
  Pill,
  PillsInput,
  Popover,
  ScrollArea,
  Text,
  TextInput,
} from '@mantine/core';
import { IconChevronDown, IconChevronRight, IconFileText, IconFolder, IconSearch } from '@tabler/icons-react';
import { useState } from 'react';
import { documentName } from '@/api/documents';
import { topicPathLabel, type TopicTree } from '@/api/topics';
import type { DocumentDto, TopicNode } from '@/api/types';
import {
  addDocuments,
  addTopic,
  coveredDocumentIds,
  removeDocuments,
  subtreeDocumentIds,
  type DocumentsByTopic,
  type SourceSelection,
} from './sourceSelection';

interface SourceTreePickerProps {
  tree: TopicTree;
  /** Undefined while they load. */
  documents?: DocumentsByTopic;
  value: SourceSelection;
  onChange: (value: SourceSelection) => void;
  error?: React.ReactNode;
}

/** More chips than this are summed up as "+3 more". */
const MAX_CHIPS = 8;

/** A topic with what the tree shows of it: everything, or what matches the search. */
interface Branch {
  node: TopicNode;
  documents: DocumentDto[];
  children: Branch[];
  /** Ids of every document shown in this topic and its sub-topics. */
  allIds: number[];
}

/**
 * A field with the selected topics and documents as chips; clicking it opens the topic tree with the documents inside
 * their topics. A topic's checkbox selects the whole topic, a document's checkbox that document; unticking a document of
 * a selected topic keeps the rest of the topic. The search matches documents and topics. Topics without ingested
 * documents are shown but cannot be selected.
 */
export function SourceTreePicker({ tree, documents, value, onChange, error }: SourceTreePickerProps) {
  const [opened, setOpened] = useState(false);
  const [search, setSearch] = useState('');
  // Start collapsed, except the path to what is already selected (the topic preset from the Library).
  const [expanded, setExpanded] = useState<Set<number>>(() => {
    const open = new Set<number>();
    for (const topicId of value.topicIds) {
      for (let id: number | undefined = topicId; id != null; id = tree.byId.get(id)?.parentId) open.add(id);
    }
    return open;
  });

  const covered = coveredDocumentIds(value, tree.byId, documents ?? new Map());
  const query = search.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(query);

  /** `parentMatches`: a parent topic matches the search, so everything below it is shown. */
  const toBranch = (node: TopicNode, parentMatches: boolean): Branch | undefined => {
    const all = parentMatches || matches(node.name);
    const docs = (documents?.get(node.id) ?? []).filter((d) => all || matches(documentName(d)));
    const children = toBranches(node.children, all);
    const allIds = [...docs.map((d) => d.id!), ...children.flatMap((c) => c.allIds)];
    // Without a search the tree is complete, also with topics that have no documents.
    return allIds.length || !query ? { node, documents: docs, children, allIds } : undefined;
  };
  const toBranches = (nodes: TopicNode[], parentMatches: boolean): Branch[] =>
    nodes.map((n) => toBranch(n, parentMatches)).filter((b): b is Branch => !!b);
  const branches = toBranches(tree.roots, !query);

  const names = new Map([...(documents?.values() ?? [])].flat().map((d) => [d.id, documentName(d)]));
  const chips = [
    ...value.topicIds.map((id) => ({
      key: `topic-${id}`,
      label: tree.byId.get(id)?.name ?? `Topic ${id}`,
      title: `All of ${topicPathLabel(tree, id)}`,
      icon: <IconFolder size={12} />,
      remove: () => onChange({ ...value, topicIds: value.topicIds.filter((t) => t !== id) }),
    })),
    ...value.documentIds.map((id) => ({
      key: `document-${id}`,
      label: names.get(id) ?? `Document ${id}`,
      title: undefined,
      icon: <IconFileText size={12} />,
      remove: () => onChange({ ...value, documentIds: value.documentIds.filter((d) => d !== id) }),
    })),
  ];

  const select = (ids: number[], checked: boolean) =>
    onChange(
      checked
        ? addDocuments(value, ids, covered)
        : removeDocuments(value, ids, tree.byId, documents ?? new Map()),
    );

  const selectTopic = (node: TopicNode, shownIds: number[], checked: boolean) => {
    // With a search, only the documents it shows are meant, unless that is the whole topic.
    const whole = !!documents && shownIds.length === subtreeDocumentIds(node, documents).length;
    if (checked && whole) onChange(addTopic(value, node, documents));
    else select(shownIds, checked);
  };

  const toggleExpanded = (id: number) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const changeOpened = (open: boolean) => {
    setOpened(open);
    if (!open) setSearch('');
  };

  const renderBranch = (
    { node, documents: docs, children, allIds }: Branch,
    depth: number,
  ): React.ReactNode => {
    const count = allIds.filter((id) => covered.has(id)).length;
    // Search results are always unfolded.
    const isOpen = !!query || expanded.has(node.id);
    return (
      <Box key={node.id}>
        <Group gap={4} wrap="nowrap" pl={depth * 20} py={3}>
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            disabled={!!query || (docs.length === 0 && children.length === 0)}
            onClick={() => toggleExpanded(node.id)}
            aria-label={isOpen ? `Collapse ${node.name}` : `Expand ${node.name}`}
          >
            {isOpen ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
          </ActionIcon>
          <Checkbox
            disabled={allIds.length === 0}
            checked={count > 0 && count === allIds.length}
            indeterminate={count > 0 && count < allIds.length}
            // A partly selected topic becomes fully selected first.
            onChange={() => selectTopic(node, allIds, count < allIds.length)}
            aria-label={`All of ${node.name}`}
          />
          {/* The name unfolds the topic; only the checkbox selects its documents. */}
          <Group
            gap={6}
            wrap="nowrap"
            pl={6}
            onClick={() => !query && toggleExpanded(node.id)}
            style={{ cursor: query ? undefined : 'pointer' }}
          >
            <Text size="sm" fw={600} c={allIds.length ? undefined : 'dimmed'}>
              {node.name}
            </Text>
            <Badge
              size="xs"
              variant={allIds.length ? 'light' : 'default'}
              color={allIds.length ? 'teal' : 'gray'}
              tt="none"
            >
              {count > 0
                ? `${count} of ${allIds.length}`
                : `${allIds.length} doc${allIds.length === 1 ? '' : 's'}`}
            </Badge>
          </Group>
        </Group>
        {isOpen && (
          <>
            {docs.map((doc) => (
              <Box key={doc.id} pl={(depth + 1) * 20 + 26} py={3}>
                <Checkbox
                  checked={covered.has(doc.id!)}
                  onChange={(e) => select([doc.id!], e.currentTarget.checked)}
                  label={documentName(doc)}
                />
              </Box>
            ))}
            {children.map((child) => renderBranch(child, depth + 1))}
          </>
        )}
      </Box>
    );
  };

  return (
    <Popover
      opened={opened}
      onChange={changeOpened}
      position="bottom-start"
      // Always open below the field, even near the bottom of the window: the page scrolls instead.
      middlewares={{ flip: false, shift: false }}
      width="target"
      shadow="md"
      trapFocus
      returnFocus
    >
      <Popover.Target>
        <PillsInput
          label="Source"
          description="Choose whole topics, single documents, or both. A topic includes all its sub-topics."
          error={error}
          pointer
          onClick={() => changeOpened(!opened)}
          rightSection={<Combobox.Chevron />}
          rightSectionPointerEvents="none"
        >
          <Pill.Group>
            {chips.slice(0, MAX_CHIPS).map((chip) => (
              <Pill
                key={chip.key}
                title={chip.title}
                withRemoveButton
                onRemove={chip.remove}
                // Removing a chip must not open or close the tree.
                onClick={(e) => e.stopPropagation()}
              >
                <Group gap={4} wrap="nowrap" component="span" display="inline-flex">
                  {chip.icon}
                  {chip.label}
                </Group>
              </Pill>
            ))}
            {chips.length > MAX_CHIPS && (
              <Text size="sm" c="dimmed">
                +{chips.length - MAX_CHIPS} more
              </Text>
            )}
            <PillsInput.Field
              type={chips.length ? 'auto' : 'visible'}
              readOnly
              pointer
              placeholder={chips.length ? undefined : 'Choose topics or documents'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  changeOpened(true);
                }
              }}
            />
          </Pill.Group>
        </PillsInput>
      </Popover.Target>
      <Popover.Dropdown p="xs">
        <TextInput
          data-autofocus
          placeholder="Search documents and topics"
          aria-label="Search documents and topics"
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          // Enter would submit the form the field is in.
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          mb="xs"
        />
        <ScrollArea.Autosize mah={360}>
          {!documents ? (
            <Loader size="sm" m="xs" />
          ) : branches.length ? (
            branches.map((branch) => renderBranch(branch, 0))
          ) : (
            <Text size="sm" c="dimmed" p="xs">
              {query ? 'No document or topic matches.' : 'There are no topics yet.'}
            </Text>
          )}
        </ScrollArea.Autosize>
        <Group justify="space-between" mt="xs">
          <Text size="xs" c="dimmed">
            {covered.size} document{covered.size === 1 ? '' : 's'} selected
          </Text>
          <Group gap="xs">
            {chips.length > 0 && (
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                onClick={() => onChange({ topicIds: [], documentIds: [] })}
              >
                Clear
              </Button>
            )}
            <Button size="xs" variant="default" onClick={() => changeOpened(false)}>
              Done
            </Button>
          </Group>
        </Group>
      </Popover.Dropdown>
    </Popover>
  );
}
