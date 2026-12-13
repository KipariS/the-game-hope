/**
 * Item kinds. The three resources of the demo, plus `quest`: story things (keys) that cannot be
 * left in a crate and do not count as resources.
 */
export type ItemCategory = 'scrap' | 'parts' | 'valuable' | 'quest';
export const ITEM_CATEGORIES: readonly ItemCategory[] = ['scrap', 'parts', 'valuable', 'quest'];

/** How rare a thing is. Rare finds get a golden name and frame, like the good drops in Diablo. */
export type ItemRarity = 'common' | 'rare';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  /** How many fit in one slot. */
  maxStack: number;
  rarity?: ItemRarity;
  /** One or two lines shown when the item is selected in the backpack. */
  desc?: string;
}

export interface Slot {
  itemId: string;
  count: number;
}
