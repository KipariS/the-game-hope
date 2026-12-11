export type ItemCategory = 'scrap' | 'parts' | 'valuable';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  maxStack: number;
}

export interface Slot {
  itemId: string;
  count: number;
}
