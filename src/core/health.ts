// Health: hearts, damage with a short moment of safety after a hit, healing. Pure TypeScript, no Phaser.

export interface HealthParams {
  /** Hearts when full. */
  max: number;
  /** Seconds after a hit when nothing can hurt her again (so one bite is one heart, not five). */
  invulnerableFor: number;
}

export class Health {
  hp: number;
  /** Seconds of safety left after the last hit. */
  private safe = 0;

  constructor(readonly params: HealthParams, hp = params.max) {
    this.hp = Math.max(0, Math.min(params.max, hp));
  }

  get dead(): boolean {
    return this.hp <= 0;
  }

  get full(): boolean {
    return this.hp >= this.params.max;
  }

  /** True while she is safe after a hit (the sprite blinks). */
  get invulnerable(): boolean {
    return this.safe > 0;
  }

  update(dt: number): void {
    this.safe = Math.max(0, this.safe - dt);
  }

  /** Takes `amount` hearts unless she was just hit. Returns true if the hit landed. */
  damage(amount: number): boolean {
    if (this.dead || this.safe > 0 || amount <= 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.safe = this.params.invulnerableFor;
    return true;
  }

  /** Gives back up to `amount` hearts. Returns how many it really gave. */
  heal(amount: number): number {
    const before = this.hp;
    this.hp = Math.min(this.params.max, this.hp + Math.max(0, amount));
    return this.hp - before;
  }

  /** Back to `hp` hearts (after waking up at the door), safe for a moment. */
  reset(hp = this.params.max): void {
    this.hp = Math.max(1, Math.min(this.params.max, hp));
    this.safe = this.params.invulnerableFor;
  }
}
