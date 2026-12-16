export {
  ARI_NO_ANA_EXCLUDE_STARTS_WITH,
  stripSingleFullWidthIndent,
  formatReaderBody,
} from './editorIndentation';
export type { AuthorIndentMode, ReaderIndentMode } from './editorIndentation';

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
