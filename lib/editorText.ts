import { jisage } from 'jisage-core';

export type AuthorIndentMode = 'none' | 'jisage' | 'raw';
export type ReaderIndentMode = 'none' | 'jisage' | 'author';

export const ARI_NO_ANA_EXCLUDE_STARTS_WITH = Object.freeze([
  '「',
  '『',
  '〖',
  '〈',
  '《',
  '（',
  '(',
  '“',
  '"',
  '‘',
  "'",
  '［',
  '[',
  '〔',
  '｛',
  '{',
  '＜',
  '<',
]);

const FULL_WIDTH_INDENT = '　';

export const stripSingleFullWidthIndent = (body: string): string => {
  const parts = body.split(/(\r\n|\n|\r)/);

  for (let i = 0; i < parts.length; i += 2) {
    const line = parts[i];
    const hasBom = i === 0 && line.startsWith('\uFEFF');
    const bom = hasBom ? '\uFEFF' : '';
    const content = hasBom ? line.slice(1) : line;

    if (!content.startsWith(FULL_WIDTH_INDENT)) continue;
    if (content.startsWith(FULL_WIDTH_INDENT + FULL_WIDTH_INDENT)) continue;
    if (content.slice(FULL_WIDTH_INDENT.length).trim().length === 0) continue;

    parts[i] = `${bom}${content.slice(FULL_WIDTH_INDENT.length)}`;
  }

  return parts.join('');
};

/**
 * Same reader-facing indentation policy as ari-no-ana-neo/services/jisageAdapter.ts.
 * The source text itself is never modified or persisted in formatted form.
 */
export const formatReaderBody = (
  body: string,
  mode: ReaderIndentMode,
  authorIndentMode: AuthorIndentMode = 'raw',
): string => {
  const effectiveMode = mode === 'author'
    ? (authorIndentMode === 'jisage' ? 'jisage' : 'none')
    : mode;

  const shouldNormalizeSingleIndent = mode === 'none' || effectiveMode === 'jisage';
  const normalizedBody = shouldNormalizeSingleIndent
    ? stripSingleFullWidthIndent(body)
    : body;

  if (effectiveMode === 'none') return normalizedBody;

  return jisage(normalizedBody, {
    indent: FULL_WIDTH_INDENT,
    excludeStartsWith: ARI_NO_ANA_EXCLUDE_STARTS_WITH,
  });
};

export const isHalfWidth = (ch: string): boolean => {
  const code = ch.charCodeAt(0);
  return code <= 0x7F || (code >= 0xFF61 && code <= 0xFF9F);
};

export const countFullWidthCells = (text: string): number => {
  let cells = 0;
  for (const ch of text) cells += isHalfWidth(ch) ? 0.5 : 1;
  return cells;
};

export const countBodyCharacters = (text: string): number => {
  if (!text) return 0;
  return text.replace(/[\n\r \u3000\t]/g, '').length;
};

/** Same 20x20 manuscript-paper estimate as ari-no-ana-neo/utils.ts. */
export const formatManuscriptPages = (text: string): string => {
  if (!text || text.trim().length === 0) return '';

  const CELLS_PER_LINE = 20;
  const CELLS_PER_PAGE = 400;
  let totalCells = 0;

  for (const line of text.split('\n')) {
    if (line.length === 0) {
      totalCells += CELLS_PER_LINE;
    } else {
      totalCells += Math.ceil(countFullWidthCells(line) / CELLS_PER_LINE) * CELLS_PER_LINE;
    }
  }

  if (totalCells < CELLS_PER_PAGE) return '1枚未満';
  return `【${Math.ceil(totalCells / CELLS_PER_PAGE)} 枚】`;
};
