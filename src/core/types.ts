/**
 * Item kinds. The three resources of the demo, `quest`: story things (keys) that cannot be
 * left in a crate and do not count as resources, and `gear`: things she wears (a backpack, a cap...).
 */
export type ItemCategory = 'scrap' | 'parts' | 'valuable' | 'quest' | 'gear';
export const ITEM_CATEGORIES: readonly ItemCategory[] = ['scrap', 'parts', 'valuable', 'quest', 'gear'];

/** Where on her body a thing is worn. She has two `trinket` and two `hand` places (see EQUIP_SLOTS in core/gear.ts). */
export type EquipSlot = 'head' | 'torso' | 'legs' | 'trinket' | 'backpack' | 'hand';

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
  /** Hearts it gives back when she patches herself up with it (Q): bandage 1, medkit 3. */
  heal?: number;
  /** A tool she keeps and uses on things in the world (the shovel): never used up. */
  tool?: boolean;
  /** Gear: where she wears it. */
  equip?: EquipSlot;
  /** A backpack: how many carry slots it adds while she wears it. */
  bagSlots?: number;
}

export interface Slot {
  itemId: string;
  count: number;
}
