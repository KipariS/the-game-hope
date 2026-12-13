// Content = data, not code. Game logic reads content only through this module.
import itemsJson from './items.json';
import stringsRu from './strings.ru.json';
import notesJson from './notes.json';
import lootJson from './loot.json';
import type { ItemDef } from '../core/types';
import type { LootTable } from '../core/loot';

export const items: readonly ItemDef[] = itemsJson as ItemDef[];
const itemsById = new Map(items.map((i) => [i.id, i]));

/** An item by id; unknown ids show up as a visible placeholder instead of crashing the game. */
export function itemDef(id: string): ItemDef {
  return itemsById.get(id) ?? { id, name: `?${id}`, category: 'scrap', maxStack: 1 };
}

/** Loot tables by name (the `loot` property of a crate in the level). */
export const lootTables: Readonly<Record<string, LootTable>> = Object.fromEntries(
  Object.entries(lootJson).filter(([k]) => !k.startsWith('_')),
) as Record<string, LootTable>;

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
