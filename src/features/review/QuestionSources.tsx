import { Fragment, type ReactNode } from 'react';
import { Anchor, Text, Tooltip } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import { fileLinksNeedToken, openFileInNewTab } from '@/api/client';
import { documentPreviewUrl } from '@/api/documents';
import type { QuestionSourceDto } from '@/api/types';

const DELETED = 'a deleted document';

/** "page 2" or "pages 1–3, 5": the pages of all the passages, each once. */
function pagesOf(sources: QuestionSourceDto[]): string | undefined {
  const ranges: [number, number][] = [];
  const known = sources.filter((s) => s.startPage != null);
  for (const { startPage, endPage } of known.sort((a, b) => a.startPage! - b.startPage!)) {
    const [from, to] = [startPage!, Math.max(startPage!, endPage ?? startPage!)];
    const last = ranges.at(-1);
    if (last && from <= last[1] + 1) last[1] = Math.max(last[1], to);
    else ranges.push([from, to]);
  }
  if (!ranges.length) return undefined;
  const single = ranges.length === 1 && ranges[0][0] === ranges[0][1];
  return `${single ? 'page' : 'pages'} ${ranges.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(', ')}`;
}

/**
 * Document and pages of passages of one document, as a link to the first of the pages in the PDF. With a `text`
 * written from them that text is the link, and document and pages show on hover.
 */
function SourceLink({ sources, text }: { sources: QuestionSourceDto[]; text?: string }) {
  const { documentId, documentTitle } = sources[0];
  const label =
    documentId == null
      ? DELETED
      : [documentTitle ?? 'Untitled document', pagesOf(sources)].filter(Boolean).join(', ');
  const firstPage = Math.min(...sources.map((s) => s.startPage ?? 1));
  const url = documentId != null && `${documentPreviewUrl(documentId)}#page=${firstPage}`;
  const content = url ? (
    <Anchor
      inherit
      c={text ? 'dimmed' : undefined}
      href={url}
      target="_blank"
      rel="noreferrer"
      onClick={(event) => {
        // With sign-in the file needs the access token, which a plain link can't send.
        if (!fileLinksNeedToken()) return;
        event.preventDefault();
        void openFileInNewTab(url);
      }}
    >
      {text ?? label}
    </Anchor>
  ) : (
    <span>{text ?? label}</span>
  );
  if (!text) return content;
  return (
    <Tooltip label={label} events={{ hover: true, focus: true, touch: true }}>
      {content}
    </Tooltip>
  );
}

/**
 * A question's explanation, linked to the document it was written from. Several documents
 * don't fit one link, and without an explanation there is none: they are listed in a line instead.
 */
export function QuestionExplanation({
  explanation,
  sources,
  sourceChunkIds,
  size = 'sm',
}: {
  explanation?: string;
  sources?: QuestionSourceDto[];
  sourceChunkIds?: number[];
  size?: 'xs' | 'sm';
}) {
  // Each document once; deleted ones are not told apart. The other sources are only named in a verifier's reason.
  const documents = new Map<number | undefined, QuestionSourceDto[]>();
  for (const source of sources ?? []) {
    if (!sourceChunkIds?.includes(source.chunkId!)) continue;
    const key = source.documentId ?? undefined;
    documents.set(key, [...(documents.get(key) ?? []), source]);
  }
  const passages = [...documents.values()];
  const linked = explanation && passages.length === 1;
  return (
    <>
      {explanation && (
        <Text size={size} c="dimmed">
          <Text span inherit fw={500}>
            Explanation:{' '}
          </Text>
          <Text span inherit fs="italic">
            {linked ? <SourceLink sources={passages[0]} text={explanation} /> : explanation}
          </Text>
        </Text>
      )}
      {!linked && passages.length > 0 && (
        <Text size={size} c="dimmed">
          <Text span inherit fw={500}>
            {passages.length > 1 ? 'Sources' : 'Source'}:{' '}
          </Text>
          {passages.map((ofDocument, i) => (
            <Fragment key={ofDocument[0].chunkId}>
              {i > 0 && ' · '}
              <SourceLink sources={ofDocument} />
            </Fragment>
          ))}
        </Text>
      )}
    </>
  );
}

/** "Source 411", "source chunk 411", "Sources 411 and 412": how the verifier names the passages it was given. */
const SOURCE_IDS =
  /\b(?:sources?|chunks?)(?:\s+chunks?)?(?:\s+ids?)?\s*#?(\d+(?:(?:\s*,\s*|\s+and\s+)\d+)*)\b/gi;

/** Text with the ids of its sources shown as document and page. */
function SourcedText({ text, sources }: { text: string; sources?: QuestionSourceDto[] }) {
  // Without the sources nothing is known about the ids, also not that a document was deleted.
  if (!sources) return <>{text}</>;
  const byId = new Map(sources.map((s) => [String(s.chunkId), s]));
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(SOURCE_IDS)) {
    parts.push(text.slice(end, match.index));
    // Odd parts are the numbers, even ones the text between them.
    match[1].split(/(\d+)/).forEach((part, i) => {
      const source = byId.get(part);
      if (i % 2 && source) parts.push(<SourceLink sources={[source]} />);
      else parts.push(i % 2 ? DELETED : part);
    });
    end = match.index + match[0].length;
  }
  parts.push(text.slice(end));
  return parts.map((part, i) => <Fragment key={i}>{part}</Fragment>);
}

/** The usual shape of a reason: Source 411 states: 'quote' conclusion. Also "Source chunk 411", "Source 201 and 202 state". */
const QUOTE =
  /^sources?\s+(?:chunks?\s+)?\d+(?:(?:\s*,\s*|\s+and\s+)\d+)*\s+states?:\s*(['"])(.+?)\1(?:\s+(.*))?$/is;
/** A conclusion that contradicts the flag, e.g. "It is not a summit, so the original answer is false." */
const CONTRADICTS =
  /\b(?:answer|statement|it|this)\s+is\s+(?:\w+ly\s+)?(?:false|incorrect|wrong|not\s+(?:\w+ly\s+)?(?:true|correct))\b/i;
/** The suggested fix is shown right below. */
const REPLACEMENT = /\s*a clearly false replacement is provided\.?\s*$/i;

/**
 * Why the verifier flagged an option: its quote, or the plain text of any other reason. What follows the quote only
 * repeats the flag in ever new words ("This makes the original answer TRUE"), so it shows only if it contradicts it.
 */
export function FlagReason({ reason, sources }: { reason?: string; sources?: QuestionSourceDto[] }) {
  const [, , quote, conclusion] = reason?.trim().match(QUOTE) ?? [];
  const rest = !quote
    ? reason
    : conclusion && CONTRADICTS.test(conclusion)
      ? conclusion.replace(REPLACEMENT, '')
      : undefined;
  return (
    <>
      <Text size="xs">
        <IconAlertTriangle
          size={14}
          color="var(--mantine-color-orange-6)"
          style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
        />
        {/* Like the Needs review badge: its text color, in dark mode its tint, as its text is almost white there. */}
        <Text
          span
          inherit
          fw={600}
          c="light-dark(var(--mantine-color-orange-light-color), var(--mantine-color-orange-3))"
        >
          This answer may be correct too{quote && ': '}
        </Text>
        {quote}
      </Text>
      {rest && (
        <Text size="xs" c="dimmed">
          <SourcedText text={rest} sources={sources} />
        </Text>
      )}
    </>
  );
}
