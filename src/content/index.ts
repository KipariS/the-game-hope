// Content = data, not code. Game logic reads content only through this module.
import itemsJson from './items.json';
import stringsRu from './strings.ru.json';
import notesJson from './notes.json';
import type { ItemDef } from '../core/types';

export const items: readonly ItemDef[] = itemsJson as ItemDef[];

const strings: Record<string, string> = stringsRu;

/** Look up a UI string by key. Missing keys show up as the key itself, so they are easy to spot. */
export function t(key: string): string {
  return strings[key] ?? key;
}

export interface NoteDef {
  title: string;
  text: string;
}

const notes = notesJson as unknown as Record<string, NoteDef>;

/** A note by its id (the `note` property of a note point in the level). */
export function note(id: string): NoteDef {
  const n = id.startsWith('_') ? undefined : notes[id];
  return n ?? { title: id, text: `(нет записки "${id}" в content/notes.json)` };
}

/** Ids of all notes, for tests. */
export const noteIds: readonly string[] = Object.keys(notes).filter((k) => !k.startsWith('_'));
