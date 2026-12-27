import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  Collapse,
  Group,
  Loader,
  NumberInput,
  Overlay,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { useDisclosure } from '@mantine/hooks';
import {
  IconChevronDown,
  IconChevronRight,
  IconInfoCircle,
  IconRestore,
  IconSparkles,
} from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { documentName, useAllIngestedDocuments } from '@/api/documents';
import { useGenerateTest, useTestDefaults } from '@/api/tests';
import { focusSuggestionsFor, useDevFocusSuggestions, useTopicTree, type TopicTree } from '@/api/topics';
import type { DocumentDto, TestInput } from '@/api/types';
import { ANSWER_CARDINALITIES, COVERAGE_MODES, DIFFICULTIES, LANGUAGES } from '@/shared/enums';
import { PageHeader } from '@/shared/components';
import { formatDuration } from '@/shared/format';
import { useNow } from '@/shared/useNow';
import { SourceTreePicker } from './SourceTreePicker';

/** "A", "A & B" or "A, B +3 more". */
function joinNames(names: string[]): string {
  if (names.length <= 2) return names.join(' & ');
  return `${names.slice(0, 2).join(', ')} +${names.length - 2} more`;
}

/**
 * Default test name, e.g. "Core Java & Multithreading – Medium (10 questions)".
 * The backend requires a name but doesn't invent one; the user can overwrite this suggestion.
 */
function suggestTestName(v: FormValues, tree: TopicTree | undefined, docs: DocumentDto[]): string {
  const sourceNames = [
    ...v.topicIds.map((id) => tree?.byId.get(id)?.name),
    ...v.documentIds.map((id) => docs.find((d) => d.id === id)).map((d) => d && documentName(d)),
  ].filter((n): n is string => !!n);
  const source = sourceNames.length ? joinNames(sourceNames) : 'New test';
  const difficulty = DIFFICULTIES.find((d) => d.value === v.difficulty)?.label;
  const count = Number(v.questionCount);
  const details = [difficulty, count >= 1 ? `(${count} questions)` : undefined].filter(Boolean).join(' ');
  return details ? `${source} – ${details}` : source;
}

interface FormValues {
  name: string;
  description: string;
  topicIds: number[];
  documentIds: number[];
  questionCount: number | string;
  difficulty: string | null;
  answerCardinality: string | null;
  coverageMode: string | null;
  focusQuery: string;
  avoidRepeats: boolean;
  language: string | null;
  // advanced
  generationModel: string;
  promptTemplateId: string;
  temperature: number | string;
  maxOutputTokens: number | string;
  verificationModel: string;
}

/** Empty fields are left out, so the server applies its kg.testgen.defaults.* values. */
function toTestInput(v: FormValues): TestInput {
  const text = (s: string) => s.trim() || undefined;
  const num = (n: number | string) => (n === '' || n == null ? undefined : Number(n));

  const generationParams: Record<string, unknown> = {};
  if (num(v.temperature) != null) generationParams.temperature = num(v.temperature);
  if (num(v.maxOutputTokens) != null) generationParams.maxOutputTokens = num(v.maxOutputTokens);
  if (text(v.verificationModel)) generationParams.verificationModel = text(v.verificationModel);

  return {
    name: v.name.trim(),
    description: text(v.description),
    topicIds: v.topicIds.length ? v.topicIds : undefined,
    documentIds: v.documentIds.length ? v.documentIds : undefined,
    questionCount: num(v.questionCount),
    difficulty: v.difficulty ?? undefined,
    answerCardinality: v.answerCardinality ?? undefined,
    coverageMode: v.coverageMode ?? undefined,
    focusQuery: v.coverageMode === 'FOCUSED' ? text(v.focusQuery) : undefined,
    avoidRepeats: v.avoidRepeats,
    language: v.language ?? undefined,
    generationModel: text(v.generationModel),
    promptTemplateId: text(v.promptTemplateId),
    generationParams: Object.keys(generationParams).length ? generationParams : undefined,
  };
}

export function GenerateTestPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: tree } = useTopicTree();
  const { data: devSuggestions } = useDevFocusSuggestions();
  const generate = useGenerateTest();
  const [advancedOpen, { toggle: toggleAdvanced }] = useDisclosure(false);

  const presetTopic = searchParams.get('topicId');
  const { data: defaults } = useTestDefaults();
  // The workspace's limit (ADR014); without one the form still stops somewhere.
  const maxQuestions = defaults ? (defaults.maxQuestionCount ?? 100) : undefined;
  const form = useForm<FormValues>({
    initialValues: {
      name: '',
      description: '',
      topicIds: presetTopic ? [Number(presetTopic)] : [],
      documentIds: [],
      questionCount: 10,
      difficulty: 'MEDIUM',
      answerCardinality: 'SINGLE_CORRECT',
      coverageMode: 'BALANCED_PER_DOC_CHUNKS',
      focusQuery: '',
      avoidRepeats: false,
      language: 'EN',
      generationModel: '',
      promptTemplateId: '',
      temperature: '',
      maxOutputTokens: '',
      verificationModel: '',
    },
    validate: {
      name: (v) => (v.trim() ? null : 'Enter a name for the test'),
      topicIds: (v, values) =>
        v.length === 0 && values.documentIds.length === 0 ? 'Pick at least one topic or document' : null,
      questionCount: (v) =>
        Number(v) < 1
          ? 'At least 1 question'
          : maxQuestions && Number(v) > maxQuestions
            ? `At most ${maxQuestions} questions`
            : null,
      focusQuery: (v, values) =>
        values.coverageMode === 'FOCUSED' && !v.trim() ? 'Describe what the questions should be about' : null,
    },
  });

  // Start from the workspace's own defaults (Workspace settings, else the system values) once they load, for every
  // field the user has not changed yet. The values above only fill the form until then.
  useEffect(() => {
    if (!defaults) return;
    const fromServer: Partial<FormValues> = {
      questionCount:
        defaults.questionCount != null
          ? Math.min(defaults.questionCount, defaults.maxQuestionCount ?? defaults.questionCount)
          : undefined,
      difficulty: defaults.difficulty ?? undefined,
      answerCardinality: defaults.answerCardinality ?? undefined,
      coverageMode: defaults.coverageMode ?? undefined,
      language: defaults.language ?? undefined,
    };
    const untouched = Object.fromEntries(
      Object.entries(fromServer).filter(([field, value]) => value !== undefined && !form.isTouched(field)),
    );
    form.setValues(untouched);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaults]);

  const documentsByTopic = useAllIngestedDocuments();
  const documents = [...(documentsByTopic?.values() ?? [])].flat();
  const chosenDocuments = documents.filter((d) => form.values.documentIds.includes(d.id!));

  // Focus suggestions of the chosen topics and the documents' topics (with their parents and sub-topics), for FOCUSED coverage. Only the
  // dev-seeded demo topics have any.
  const focusSuggestions = tree
    ? focusSuggestionsFor(tree, devSuggestions ?? new Map(), [
        ...new Set([...form.values.topicIds, ...chosenDocuments.map((d) => d.topicId!)]),
      ])
    : [];

  // Test name: suggested from the chosen source and settings until the user types their own.
  const [nameEdited, setNameEdited] = useState(false);
  const suggestedName = suggestTestName(form.values, tree, documents);
  useEffect(() => {
    if (!nameEdited) form.setFieldValue('name', suggestedName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestedName, nameEdited]);
  const useSuggestedName = () => {
    setNameEdited(false);
    form.setFieldValue('name', suggestedName);
  };

  // "Running for 2m 10s" while the request is pending.
  const now = useNow(generate.isPending);
  const elapsed = generate.isPending
    ? formatDuration(new Date(generate.submittedAt).toISOString(), new Date(now).toISOString())
    : '';

  // Errors are shown as a notification by the global handler.
  const submit = form.onSubmit((values) => {
    generate.mutate(toTestInput(values), { onSuccess: (test) => navigate(`/tests/${test.id}`) });
  });

  return (
    <>
      <PageHeader
        eyebrow="Assessments"
        title="Generate test"
        description="Choose the source material and the test settings. Only ingested documents are used."
        icon={IconSparkles}
      />
      <Stack pos="relative" gap="lg">
        <Paper p="lg" pos="relative">
          {generate.isPending && (
            <Overlay blur={4} backgroundOpacity={0.35} radius="lg" center zIndex={5}>
              <Stack align="center" gap="xs" maw={460} px="md">
                <div className="kg-ai-ring" />
                <Text fw={800} size="lg" mt="sm" className="kg-gradient-text" ff="heading">
                  Writing your questions
                </Text>
                <Text fw={600}>{elapsed}</Text>
                <Text size="sm" c="dimmed" ta="center">
                  Retrieving passages, writing questions and verifying the answers can take several minutes.
                  The test keeps generating on the server if you leave this page.
                </Text>
                <Button variant="default" size="xs" mt="xs" onClick={() => navigate('/tests')}>
                  Continue in background
                </Button>
              </Stack>
            </Overlay>
          )}

          <form onSubmit={submit}>
            <Stack gap="md">
              <TextInput
                label="Test name"
                description={
                  nameEdited
                    ? 'Your own name. Use the button on the right to go back to the suggested one.'
                    : 'Suggested from the source and settings below. Type to use your own.'
                }
                withAsterisk
                maxLength={200}
                {...form.getInputProps('name')}
                onChange={(e) => {
                  form.setFieldValue('name', e.currentTarget.value);
                  setNameEdited(true);
                }}
                rightSection={
                  nameEdited && (
                    <Tooltip label="Use the suggested name">
                      <ActionIcon
                        variant="subtle"
                        color="gray"
                        onClick={useSuggestedName}
                        aria-label="Use the suggested name"
                      >
                        <IconRestore size={16} />
                      </ActionIcon>
                    </Tooltip>
                  )
                }
              />
              <Textarea
                label="Description"
                description="Optional. For example who the test is for or which chapters it covers."
                autosize
                minRows={2}
                maxLength={2000}
                {...form.getInputProps('description')}
              />

              {tree ? (
                <SourceTreePicker
                  tree={tree}
                  documents={documentsByTopic}
                  value={{ topicIds: form.values.topicIds, documentIds: form.values.documentIds }}
                  onChange={({ topicIds, documentIds }) => {
                    form.setFieldValue('topicIds', topicIds);
                    form.setFieldValue('documentIds', documentIds);
                  }}
                  error={form.errors.topicIds}
                />
              ) : (
                <Loader size="sm" />
              )}

              <SimpleGrid cols={{ base: 1, sm: 2 }}>
                <NumberInput
                  label="Number of questions"
                  min={1}
                  max={maxQuestions}
                  description={
                    defaults?.maxQuestionCount
                      ? `Up to ${defaults.maxQuestionCount} in this workspace`
                      : undefined
                  }
                  inputWrapperOrder={['label', 'input', 'description', 'error']}
                  {...form.getInputProps('questionCount')}
                />
                <Select label="Difficulty" data={DIFFICULTIES} {...form.getInputProps('difficulty')} />
                <Select
                  label="Answers"
                  data={ANSWER_CARDINALITIES}
                  {...form.getInputProps('answerCardinality')}
                />
                <Select label="Language" data={LANGUAGES} {...form.getInputProps('language')} />
                <Select label="Coverage" data={COVERAGE_MODES} {...form.getInputProps('coverageMode')} />
              </SimpleGrid>

              {form.values.coverageMode === 'FOCUSED' && (
                <Stack gap={6}>
                  <Textarea
                    label="Focus"
                    description="The subject of the questions. Passages are matched by meaning, not exact words."
                    placeholder="For example: thread pools and how to shut down an ExecutorService"
                    autosize
                    minRows={2}
                    maxRows={6}
                    maxLength={2000}
                    withAsterisk
                    {...form.getInputProps('focusQuery')}
                  />
                  {/* Suggestions stored with the selected topics; a click puts one in the field. */}
                  {focusSuggestions.length > 0 && (
                    <Group gap={6}>
                      <Text size="xs" c="dimmed">
                        Suggestions:
                      </Text>
                      {focusSuggestions.map((s) => (
                        <Button
                          key={s}
                          size="compact-xs"
                          radius="xl"
                          variant={form.values.focusQuery === s ? 'filled' : 'light'}
                          onClick={() => form.setFieldValue('focusQuery', s)}
                          styles={{ label: { whiteSpace: 'normal', textAlign: 'left' } }}
                          h="auto"
                          py={2}
                        >
                          {s}
                        </Button>
                      ))}
                    </Group>
                  )}
                </Stack>
              )}

              <Checkbox
                label="Avoid repeats"
                description="Prefer text that earlier tests in this workspace haven't used"
                {...form.getInputProps('avoidRepeats', { type: 'checkbox' })}
              />

              <UnstyledButton onClick={toggleAdvanced}>
                <Group gap={4}>
                  {advancedOpen ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                  <Text size="sm" fw={500}>
                    Advanced model settings
                  </Text>
                </Group>
              </UnstyledButton>
              <Collapse in={advancedOpen}>
                <Stack gap="sm">
                  <Alert variant="light" color="gray" icon={<IconInfoCircle size={18} />}>
                    Leave empty to use the server defaults.
                  </Alert>
                  <SimpleGrid cols={{ base: 1, sm: 2 }}>
                    <TextInput
                      label="Generation model"
                      placeholder="server default"
                      {...form.getInputProps('generationModel')}
                    />
                    <TextInput
                      label="Verification model"
                      placeholder="server default"
                      {...form.getInputProps('verificationModel')}
                    />
                    <TextInput
                      label="Prompt template id"
                      placeholder="server default"
                      {...form.getInputProps('promptTemplateId')}
                    />
                    <NumberInput
                      label="Temperature"
                      placeholder="server default"
                      min={0}
                      max={2}
                      step={0.1}
                      decimalScale={2}
                      {...form.getInputProps('temperature')}
                    />
                    <NumberInput
                      label="Max output tokens"
                      placeholder="server default"
                      min={1}
                      {...form.getInputProps('maxOutputTokens')}
                    />
                  </SimpleGrid>
                </Stack>
              </Collapse>

              <Group justify="flex-end">
                <Button
                  type="submit"
                  variant="gradient"
                  size="md"
                  leftSection={<IconSparkles size={18} />}
                  loading={generate.isPending}
                >
                  Generate test
                </Button>
              </Group>
            </Stack>
          </form>
        </Paper>
      </Stack>
    </>
  );
}
