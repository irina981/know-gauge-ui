import { Badge, Group, Paper, Stack, Text, ThemeIcon } from '@mantine/core';
import { IconCheck } from '@tabler/icons-react';
import type { QuestionSourceDto, TestQuestionOptionDto } from '@/api/types';
import { VerifierBadge } from '@/shared/components';
import { OPTION_LETTERS } from '@/shared/enums';
import { FlagReason } from './QuestionSources';

/** Options A–D of a question version. Correct answers get a green check; flagged options show the verifier's note. */
export function OptionList({
  options,
  sources,
}: {
  options?: Record<string, TestQuestionOptionDto>;
  sources?: QuestionSourceDto[];
}) {
  return (
    <Stack gap={10}>
      {OPTION_LETTERS.filter((l) => options?.[l]).map((letter) => {
        const option = options![letter];
        return (
          <Paper
            key={letter}
            px="md"
            py={12}
            radius="sm"
            style={{
              borderColor: option.flagged
                ? 'var(--mantine-color-orange-5)'
                : option.correct
                  ? 'var(--mantine-color-teal-5)'
                  : undefined,
              background: option.correct ? 'var(--mantine-color-teal-light)' : undefined,
            }}
          >
            <Group gap="sm" wrap="nowrap" align="flex-start">
              <Badge
                variant={option.correct ? 'filled' : 'default'}
                color={option.correct ? 'teal' : 'gray'}
                w={28}
                px={0}
              >
                {letter}
              </Badge>
              <Text size="sm" style={{ flex: 1 }}>
                {option.text}
              </Text>
              {option.correct && (
                <ThemeIcon size="sm" color="teal" variant="transparent">
                  <IconCheck size={16} />
                </ThemeIcon>
              )}
            </Group>

            {option.flagged && (
              <Group gap="xs" wrap="nowrap" align="flex-start" mt={16} ml={40}>
                <VerifierBadge />
                <Stack gap={8} style={{ flex: 1 }}>
                  <FlagReason reason={option.flagReason} sources={sources} />
                  {option.suggestedText && (
                    <Text size="xs">
                      {/* The green of the correct answer's check mark and of the Accept fix button. */}
                      <Text span size="xs" fw={600} c="var(--mantine-color-teal-light-color)">
                        Suggested fix:{' '}
                      </Text>
                      {option.suggestedText}
                    </Text>
                  )}
                </Stack>
              </Group>
            )}
          </Paper>
        );
      })}
    </Stack>
  );
}
