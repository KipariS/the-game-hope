// Content = data, not code. Game logic reads content only through this module.
import itemsJson from './items.json';
import stringsRu from './strings.ru.json';
import type { ItemDef } from '../core/types';

export const items: readonly ItemDef[] = itemsJson as ItemDef[];

const strings: Record<string, string> = stringsRu;

/** Look up a UI string by key. Missing keys show up as the key itself, so they are easy to spot. */
export function t(key: string): string {
  return strings[key] ?? key;
}
