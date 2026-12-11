// Rooms of a house as zones: a room stays dark until the hero walks into it. Pure TypeScript, no Phaser.
import { rectContains, type Rect } from './level';

export interface Room extends Rect {
  id: string;
  /** Shown on screen when the hero walks in. */
  label: string;
}

/** How a room looks right now: the one she is in is lit, rooms she has seen are dimmed, others are dark. */
export type RoomLook = 'lit' | 'seen' | 'dark';

export class Rooms {
  private currentId?: string;
  private readonly visited = new Set<string>();

  constructor(readonly list: readonly Room[]) {}

  get current(): Room | undefined {
    return this.list.find((r) => r.id === this.currentId);
  }

  /**
   * Call every frame with a point of the hero (her body center) while she is inside.
   * Returns the room she just walked into, if any. In a doorway (between rooms) the last room stays current.
   */
  update(x: number, y: number): Room | undefined {
    const room = this.list.find((r) => rectContains(r, x, y));
    if (!room || room.id === this.currentId) return undefined;
    this.currentId = room.id;
    this.visited.add(room.id);
    return room;
  }

  /** She went outside: no room is lit, the ones she saw stay remembered. */
  leave(): void {
    this.currentId = undefined;
  }

  look(id: string): RoomLook {
    if (id === this.currentId) return 'lit';
    return this.visited.has(id) ? 'seen' : 'dark';
  }
}
