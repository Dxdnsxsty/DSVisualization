import type { CodeLine } from '../../engine/types';

export function lines(source: string): CodeLine[] {
  return source.trim().split('\n').map(row => {
    const [text, anchor] = row.split(' @');
    return anchor ? { text, anchor } : { text };
  });
}
