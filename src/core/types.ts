/** Where on her body a thing is worn. She has two `trinket` and two `hand` places, and a `bag` (a shoulder bag) beside the backpack (see EQUIP_SLOTS in core/gear.ts). */
export type EquipSlot = 'head' | 'torso' | 'legs' | 'trinket' | 'backpack' | 'hand' | 'bag';

/** How rare a thing is. Rare finds get a golden name and frame, like the good drops in Diablo. */
export type ItemRarity = 'common' | 'rare';

export interface ItemDef {
  id: string;
  name: string;
  /** A story thing (a key, her knife): it stays with her, a crate does not take it. */
  quest?: boolean;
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
  /** In the hands: 2 = takes both hands (the shovel). One hand if not set. */
  hands?: 1 | 2;
  /** A backpack: how many carry slots it adds while she wears it. */
  bagSlots?: number;
}

export interface Slot {
  itemId: string;
  count: number;
}
