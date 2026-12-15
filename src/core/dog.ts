// A feral dog: guards its piece of the road, notices Нора, chases her, bites, and runs off when it is beaten.
// Pure TypeScript, no Phaser: the scene draws it and feeds it where the heroine is.
import type { LevelGrid } from './platformer/level';

/** Tuning, from content/dog.json. Speeds in px/s, times in seconds, distances in px. */
export interface DogParams {
  /** Hitbox. */
  width: number;
  height: number;
  walkSpeed: number;
  /** Slower than her run (200), so she can always get away. */
  runSpeed: number;
  gravity: number;
  /** How far it sees her (horizontally) while lying at home. */
  sightRange: number;
  /** She is "out of reach" when her feet are this much higher than its paws (on a car roof). */
  reachHeight: number;
  /** It gives up when she is this far away. */
  loseRange: number;
  /** Seconds of growling before it runs at her. */
  alertTime: number;
  /** It starts a bite when its nose is this close to her. */
  biteRange: number;
  /** Crouch before the lunge: the moment to jump away or hit it. */
  biteWindup: number;
  /** The lunge itself: fast and short. */
  lungeSpeed: number;
  lungeTime: number;
  /** Rest after a bite (it backs off a little). */
  biteCooldown: number;
  biteDamage: number;
  /** Hits it takes before it runs away. */
  hp: number;
  /** Seconds it is dazed after a hit, and how hard the hit pushes it. */
  stunTime: number;
  knockback: number;
  fleeSpeed: number;
  /** Seconds of barking at her while she is out of reach before it loses interest and goes home. */
  barkPatience: number;
}

export type DogState = 'rest' | 'alert' | 'chase' | 'windup' | 'lunge' | 'recover' | 'bark' | 'stunned' | 'return' | 'flee' | 'gone';
export type DogEvent = 'growl' | 'bite' | 'snap' | 'yelp' | 'bark' | 'fled' | 'calm';

/** What the dog needs to know about her each step. */
export interface DogTarget {
  centerX: number;
  bottom: number;
  height: number;
  /** In the house (or otherwise unreachable for good): the dog does not see her at all. */
  hidden: boolean;
}

export class Dog {
  /** Top-left of the hitbox. */
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  /** -1 = facing left (as the sprite is drawn), 1 = right. */
  facing: 1 | -1 = -1;
  state: DogState = 'rest';
  hp: number;
  /** Seconds spent in the current state. */
  time = 0;
  private events: DogEvent[] = [];
  private bitThisLunge = false;
  private readonly homeX: number;

  constructor(
    readonly params: DogParams,
    /** Where it lies: its feet (center, bottom). */
    home: { x: number; y: number },
    /** Its territory: it never goes past these x (px). */
    readonly range: { from: number; to: number },
  ) {
    this.homeX = home.x;
    this.x = home.x - params.width / 2;
    this.y = home.y - params.height;
    this.hp = params.hp;
  }

  get centerX(): number {
    return this.x + this.params.width / 2;
  }

  get bottom(): number {
    return this.y + this.params.height;
  }

  /** Where the teeth are: the front edge of the body. */
  get noseX(): number {
    return this.facing < 0 ? this.x : this.x + this.params.width;
  }

  /** Dangerous to be near: it is coming for her. */
  get hostile(): boolean {
    return ['alert', 'chase', 'windup', 'lunge', 'recover', 'bark'].includes(this.state);
  }

  get active(): boolean {
    return this.state !== 'gone';
  }

  /** Her pipe (or a kick) hits it. `dir` = which way the blow pushes it. Returns true if it counted. */
  hit(damage: number, dir: 1 | -1): boolean {
    if (this.state === 'flee' || this.state === 'gone') return false;
    this.hp = Math.max(0, this.hp - damage);
    this.vx = this.params.knockback * dir;
    this.vy = -160;
    this.events.push('yelp');
    if (this.hp <= 0) this.set('flee');
    else this.set('stunned');
    return true;
  }

  /** Put back as it was saved: chased off for good. */
  setGone(): void {
    this.state = 'gone';
    this.hp = 0;
  }

  step(target: DogTarget, grid: LevelGrid, dt: number): DogEvent[] {
    this.events = [];
    if (this.state === 'gone') return this.events;
    this.time += dt;
    const p = this.params;
    const dx = target.centerX - this.centerX;
    const dist = Math.abs(dx);
    const above = this.bottom - target.bottom; // > 0: she stands higher
    const inTerritory = target.centerX > this.range.from - 40 && target.centerX < this.range.to + 40;
    const canSee = !target.hidden && inTerritory && dist < p.loseRange;
    const reachable = above < p.reachHeight;
    const face = () => (this.facing = dx < 0 ? -1 : 1);

    switch (this.state) {
      case 'rest': {
        // dozes by its lair; wakes when she comes near on the ground (up on a roof she is not worth it)
        this.vx = 0;
        if (!target.hidden && inTerritory && dist < p.sightRange && reachable) {
          face();
          this.set('alert');
          this.events.push('growl');
        }
        break;
      }
      case 'alert':
        this.vx = 0;
        face();
        if (!canSee) this.set('return');
        else if (this.time >= p.alertTime) this.set('chase');
        break;
      case 'chase':
        if (!canSee) {
          this.set('return');
          this.events.push('calm');
          break;
        }
        face();
        if (!reachable) {
          this.set('bark');
          this.events.push('bark');
          break;
        }
        this.vx = p.runSpeed * this.facing;
        if (Math.abs(target.centerX - this.noseX) < p.biteRange) this.set('windup');
        break;
      case 'windup':
        this.vx = 0;
        if (this.time >= p.biteWindup) {
          face();
          this.bitThisLunge = false;
          this.set('lunge');
          this.vx = p.lungeSpeed * this.facing;
        }
        break;
      case 'lunge': {
        this.vx = p.lungeSpeed * this.facing;
        if (!this.bitThisLunge && this.touches(target)) {
          this.bitThisLunge = true;
          this.events.push('bite');
        }
        if (this.time >= p.lungeTime) {
          if (!this.bitThisLunge) this.events.push('snap');
          this.set('recover');
        }
        break;
      }
      case 'recover':
        // backs off a step, then goes again
        this.vx = this.time < p.biteCooldown * 0.4 ? -p.walkSpeed * this.facing : 0;
        if (this.time >= p.biteCooldown) this.set(canSee ? 'chase' : 'return');
        break;
      case 'bark':
        // trots up under her and barks up at the roof
        face();
        this.vx = dist > 36 ? p.walkSpeed * 1.6 * this.facing : 0;
        if (!canSee) this.set('return');
        else if (reachable) this.set('chase');
        else if (this.time >= p.barkPatience) {
          this.set('return');
          this.events.push('calm');
        } else if (Math.floor(this.time / 0.9) !== Math.floor((this.time - dt) / 0.9)) this.events.push('bark');
        break;
      case 'stunned':
        this.vx *= Math.max(0, 1 - 6 * dt);
        if (this.time >= p.stunTime) this.set(canSee ? 'recover' : 'return');
        break;
      case 'return': {
        const back = this.homeX - this.centerX;
        this.facing = back < 0 ? -1 : 1;
        this.vx = p.walkSpeed * this.facing;
        if (Math.abs(back) < 4) {
          this.vx = 0;
          this.facing = -1;
          this.set('rest');
        } else if (canSee && dist < p.sightRange && reachable) {
          this.set('alert');
          this.events.push('growl');
        }
        break;
      }
      case 'flee':
        // away from her, off its territory, and gone
        if (this.time < 0.25) {
          this.vx *= 0.9;
        } else {
          this.facing = dx > 0 ? -1 : 1;
          this.vx = p.fleeSpeed * this.facing;
        }
        break;
    }

    this.move(grid, dt);
    if (this.state === 'flee' && (this.x > this.range.to + 200 || this.x + p.width < this.range.from - 200 || this.time > 6)) {
      this.state = 'gone';
      this.events.push('fled');
    }
    return this.events;
  }

  /** The bite reaches her: her body overlaps the dog's front half. */
  private touches(t: DogTarget): boolean {
    const p = this.params;
    const front0 = this.facing < 0 ? this.x - 6 : this.centerX;
    const front1 = this.facing < 0 ? this.centerX : this.x + p.width + 6;
    const herHalf = 11;
    const overlapX = t.centerX + herHalf > front0 && t.centerX - herHalf < front1;
    const overlapY = t.bottom > this.y - 4 && t.bottom - t.height < this.bottom;
    return overlapX && overlapY;
  }

  private set(state: DogState): void {
    this.state = state;
    this.time = 0;
  }

  /** Walks on solid ground only (it does not jump onto platforms or roofs); stays in its territory, except when fleeing. */
  private move(grid: LevelGrid, dt: number): void {
    const p = this.params;
    const ts = grid.tileSize;
    // horizontal: blocked by solid tiles and by the edges of its territory
    let nx = this.x + this.vx * dt;
    if (this.state !== 'flee') {
      nx = Math.max(this.range.from, Math.min(this.range.to - p.width, nx));
    }
    const rows = [Math.floor(this.y / ts), Math.floor((this.bottom - 1) / ts)];
    const col = this.vx > 0 ? Math.floor((nx + p.width - 1) / ts) : Math.floor(nx / ts);
    if (rows.some((r) => grid.kindAt(col, r) === 'solid')) {
      nx = this.vx > 0 ? col * ts - p.width : (col + 1) * ts;
      this.vx = 0;
    }
    this.x = nx;
    // vertical: gravity onto the first solid tile below its paws
    this.vy = Math.min(this.vy + p.gravity * dt, 900);
    let ny = this.y + this.vy * dt;
    const c0 = Math.floor(this.x / ts);
    const c1 = Math.floor((this.x + p.width - 1) / ts);
    const footRow = Math.floor((ny + p.height) / ts);
    for (let c = c0; c <= c1; c++) {
      if (this.vy >= 0 && grid.kindAt(c, footRow) === 'solid' && this.bottom <= footRow * ts + 0.5) {
        ny = footRow * ts - p.height;
        this.vy = 0;
        break;
      }
    }
    this.y = ny;
  }
}
