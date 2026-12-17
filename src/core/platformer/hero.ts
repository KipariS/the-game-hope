// Hero movement rules: run, jump, crouch, ladders, one-way platforms, slopes, steps, pulling up onto ledges.
// Pure TypeScript, no Phaser.
import type { LevelGrid, Point } from './level';

/** Movement tuning. Lives in content/hero.json so it can be tweaked without touching code. */
export interface HeroParams {
  width: number;
  height: number;
  runSpeed: number;
  groundAccel: number;
  airAccel: number;
  friction: number;
  gravity: number;
  maxFallSpeed: number;
  jumpSpeed: number;
  /** When jump is released early, upward speed is multiplied by this (short hop). */
  jumpCutFactor: number;
  /** Seconds after walking off a ledge when a jump still works. */
  coyoteTime: number;
  /** Seconds a jump press is remembered before landing. */
  jumpBufferTime: number;
  climbSpeed: number;
  /** Hitbox height while crouching (crawling): under 32 px, so she fits a gap one tile high. */
  crouchHeight: number;
  /** Top speed while crouching: slow, on all fours. */
  crouchSpeed: number;
  /** A ledge up to this high (px above the feet) she steps onto by just walking. */
  stepHeight: number;
  /** A ledge up to this high she can pull herself onto (Up at the wall, or grabbing its edge in a jump). */
  mantleReach: number;
  /** Seconds a pull-up takes. */
  mantleTime: number;
}

/** Buttons held this frame. The scene maps keys (WASD, arrows, Space) to these. */
export interface HeroInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
}

export type HeroState = 'idle' | 'run' | 'jump' | 'fall' | 'climb' | 'crouch' | 'crawl' | 'mantle';
export type HeroEvent = 'jump' | 'land' | 'climb' | 'crouch' | 'stand' | 'fell-out' | 'step' | 'mantle';

const EPS = 0.001;
const DROP_THROUGH_TIME = 0.2;

export class Hero {
  /** Top-left corner of the hitbox, in pixels. */
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  onGround = false;
  climbing = false;
  /** Down held on the ground: low and slow. Stays on under a low ceiling until there is room to stand. */
  crouching = false;
  facing: 1 | -1 = 1;
  /** A pull-up onto a ledge in progress: from where to where, and how far along (0..1). */
  mantle?: { fromX: number; fromY: number; toX: number; toY: number; t: number };

  private coyote = 0;
  private jumpBuffer = 0;
  private jumpHeld = false;
  private rising = false;
  private dropThrough = 0;
  private prevJump = false;
  private prevUp = false;
  private events: HeroEvent[] = [];

  constructor(
    readonly params: HeroParams,
    private readonly spawn: Point,
  ) {
    this.respawn();
  }

  get centerX(): number {
    return this.x + this.params.width / 2;
  }

  /** Current hitbox height: lower while crouching. */
  get height(): number {
    return this.crouching ? this.params.crouchHeight : this.params.height;
  }

  get bottom(): number {
    return this.y + this.height;
  }

  get state(): HeroState {
    if (this.mantle) return 'mantle';
    if (this.climbing) return 'climb';
    if (this.crouching) return Math.abs(this.vx) > 5 ? 'crawl' : 'crouch';
    if (this.onGround) return Math.abs(this.vx) > 5 ? 'run' : 'idle';
    return this.vy < 0 ? 'jump' : 'fall';
  }

  respawn(): void {
    this.x = this.spawn.x - this.params.width / 2;
    this.y = this.spawn.y - this.params.height;
    this.vx = this.vy = 0;
    this.climbing = false;
    this.crouching = false;
    this.onGround = false;
    this.mantle = undefined;
  }

  /** Advances the simulation by dt seconds. Returns what happened (for sounds, analytics). */
  step(input: HeroInput, grid: LevelGrid, dt: number): HeroEvent[] {
    this.events = [];
    const p = this.params;
    const ts = grid.tileSize;
    const col = Math.floor(this.centerX / ts);

    // Edge detection: Space always jumps; Up/W jumps only when there is no ladder to grab.
    const upPressed = input.up && !this.prevUp;
    let jumpPressed = input.jump && !this.prevJump;
    this.prevJump = input.jump;
    this.prevUp = input.up;
    if (upPressed && !this.climbing && !this.ladderInBody(grid, col)) jumpPressed = true;
    this.jumpHeld = input.jump || input.up;

    if (this.mantle) {
      this.stepMantle(dt);
      return this.events;
    }
    // Up at a ledge she can reach, or holding towards a ledge whose edge is at her hands in the air: pull up.
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (!this.climbing && !this.crouching && (upPressed && this.onGround || (!this.onGround && dir !== 0 && dir === this.facing))) {
      if (this.tryMantle(grid, this.onGround)) return this.events;
    }

    this.jumpBuffer = jumpPressed ? p.jumpBufferTime : Math.max(0, this.jumpBuffer - dt);
    this.coyote = this.onGround ? p.coyoteTime : Math.max(0, this.coyote - dt);
    this.dropThrough = Math.max(0, this.dropThrough - dt);

    if (!this.climbing) {
      const footRow = Math.floor((this.bottom + EPS) / ts);
      const grabUp = input.up && this.ladderInBody(grid, col);
      const grabDown = input.down && this.onGround && grid.isLadderTop(col, footRow);
      if ((grabUp || grabDown) && (!this.crouching || this.canStand(grid))) {
        this.setCrouch(false);
        this.climbing = true;
        this.onGround = false;
        this.vx = 0;
        this.x = col * ts + (ts - p.width) / 2;
        this.events.push('climb');
      } else if (input.down && this.onGround && !this.crouching && this.standingOnlyOnPlatform(grid)) {
        this.dropThrough = DROP_THROUGH_TIME;
      } else if (input.down && this.onGround) {
        this.setCrouch(true);
      } else if (this.crouching && this.canStand(grid)) {
        this.setCrouch(false);
      }
    }

    if (this.climbing) this.stepClimb(input, grid, dt, jumpPressed);
    else this.stepWalk(input, grid, dt);

    if (this.y > grid.pixelHeight + 32) {
      this.events.push('fell-out');
      this.respawn();
    }
    return this.events;
  }

  private stepWalk(input: HeroInput, grid: LevelGrid, dt: number): void {
    const p = this.params;
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) this.facing = dir > 0 ? 1 : -1;

    const target = dir * (this.crouching ? p.crouchSpeed : p.runSpeed);
    const accel = dir === 0 && this.onGround ? p.friction : this.onGround ? p.groundAccel : p.airAccel;
    this.vx = approach(this.vx, target, accel * dt);

    this.vy = Math.min(this.vy + p.gravity * dt, p.maxFallSpeed);

    // No jumping from a crouch: under a low ceiling she could not stand up anyway.
    if (this.jumpBuffer > 0 && this.coyote > 0 && !this.crouching) {
      this.vy = -p.jumpSpeed;
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.rising = true;
      this.events.push('jump');
    }
    if (this.rising && !this.jumpHeld && this.vy < 0) {
      this.vy *= p.jumpCutFactor;
      this.rising = false;
    }

    const wasOnGround = this.onGround;
    this.moveX(this.vx * dt, grid);
    this.moveY(this.vy * dt, grid, this.dropThrough === 0);
    this.snapToSlope(grid, wasOnGround && this.vy >= 0);
    if (this.onGround) this.rising = false;
    if (this.onGround && !wasOnGround) this.events.push('land');
  }

  private stepClimb(input: HeroInput, grid: LevelGrid, dt: number, jumpPressed: boolean): void {
    const p = this.params;
    const ts = grid.tileSize;
    const col = Math.floor(this.centerX / ts);

    if (jumpPressed && input.jump) {
      // Let go of the ladder with a small hop.
      this.climbing = false;
      this.vy = -p.jumpSpeed * 0.6;
      this.rising = true;
      this.events.push('jump');
      return;
    }

    const dir = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    this.vx = 0;
    this.vy = dir * p.climbSpeed;
    this.moveY(this.vy * dt, grid, false);

    if (this.onGround) {
      // Reached the floor at the bottom of the ladder.
      this.climbing = false;
      this.events.push('land');
      return;
    }

    const footRow = Math.floor((this.bottom - EPS) / ts);
    if (dir < 0 && grid.kindAt(col, footRow) !== 'ladder' && grid.kindAt(col, footRow + 1) === 'ladder') {
      // Climbed past the top: step onto the ladder top.
      this.y = (footRow + 1) * ts - this.height;
      this.vy = 0;
      this.climbing = false;
      this.onGround = true;
      return;
    }
    if (!this.ladderInBody(grid, col)) this.climbing = false;
  }

  /** Crouch down or stand up, keeping the feet where they are. */
  private setCrouch(on: boolean): void {
    if (on === this.crouching) return;
    const before = this.bottom;
    this.crouching = on;
    this.y = before - this.height;
    this.events.push(on ? 'crouch' : 'stand');
  }

  /** True if there is room to stand up at full height here (no solid tile over the head). */
  canStand(grid: LevelGrid): boolean {
    const ts = grid.tileSize;
    const top = this.bottom - this.params.height;
    for (let row = Math.floor(top / ts); row <= Math.floor((this.bottom - EPS) / ts); row++)
      for (let c = Math.floor(this.x / ts); c <= Math.floor((this.x + this.params.width - EPS) / ts); c++)
        if (grid.kindAt(c, row) === 'solid') return false;
    return true;
  }

  private ladderInBody(grid: LevelGrid, col: number): boolean {
    const ts = grid.tileSize;
    const top = Math.floor(this.y / ts);
    const bottom = Math.floor((this.bottom - EPS) / ts);
    for (let row = top; row <= bottom; row++) if (grid.kindAt(col, row) === 'ladder') return true;
    return false;
  }

  /** True if every tile under the feet is a plank (no solid ground and no ladder top). */
  private standingOnlyOnPlatform(grid: LevelGrid): boolean {
    const ts = grid.tileSize;
    const row = Math.floor((this.bottom + EPS) / ts);
    let platform = false;
    for (let c = Math.floor(this.x / ts); c <= Math.floor((this.x + this.params.width - EPS) / ts); c++) {
      const k = grid.kindAt(c, row);
      if (k === 'solid' || grid.isLadderTop(c, row)) return false;
      if (k === 'platform') platform = true;
    }
    return platform;
  }

  private moveX(dx: number, grid: LevelGrid): void {
    if (dx === 0) return;
    const ts = grid.tileSize;
    const w = this.params.width;
    this.x += dx;
    const top = Math.floor(this.y / ts);
    const bottom = Math.floor((this.bottom - EPS) / ts);
    const col = dx > 0 ? Math.floor((this.x + w - EPS) / ts) : Math.floor(this.x / ts);
    for (let row = top; row <= bottom; row++) {
      if (grid.kindAt(col, row) !== 'solid') continue;
      if (this.onGround && this.tryStepUp(grid, row)) return;
      this.x = dx > 0 ? col * ts - w : (col + 1) * ts;
      this.vx = 0;
      return;
    }
  }

  /** Walking into a low ledge (its top in tile row `row`): she steps onto it if it is low enough and there is room. */
  private tryStepUp(grid: LevelGrid, row: number): boolean {
    const ts = grid.tileSize;
    const ledgeTop = row * ts;
    const rise = this.bottom - ledgeTop;
    if (rise <= EPS || rise > this.params.stepHeight + EPS) return false;
    if (!this.roomFor(grid, this.x, ledgeTop - this.height)) return false;
    this.y = ledgeTop - this.height;
    this.events.push('step');
    return true;
  }

  /** True if the hitbox placed with its top-left corner at (x, y) touches no solid tile. */
  private roomFor(grid: LevelGrid, x: number, y: number): boolean {
    const ts = grid.tileSize;
    for (let row = Math.floor(y / ts); row <= Math.floor((y + this.height - EPS) / ts); row++)
      for (let c = Math.floor(x / ts); c <= Math.floor((x + this.params.width - EPS) / ts); c++)
        if (grid.kindAt(c, row) === 'solid') return false;
    return true;
  }

  /**
   * Keeps the feet on a slope: lifts her out of it while walking up, and while walking down keeps her on it
   * instead of hopping off (`stick`). The ground line is taken under her centre.
   */
  private snapToSlope(grid: LevelGrid, stick: boolean): void {
    const ts = grid.tileSize;
    const cx = this.centerX;
    const col = Math.floor(cx / ts);
    let best: number | undefined;
    for (let row = Math.floor((this.bottom - ts) / ts); row <= Math.floor((this.bottom + ts) / ts); row++) {
      const s = grid.slopeSurface(col, row, cx);
      if (s === undefined) continue;
      const inside = this.bottom >= s - EPS && this.bottom <= s + ts;
      const below = stick && s > this.bottom && s - this.bottom <= ts * 0.75;
      if ((inside || below) && (best === undefined || s < best)) best = s;
    }
    if (best === undefined && stick && !this.onGround) best = this.groundBelow(grid, ts / 4);
    if (best === undefined || this.vy < 0) return;
    if (!this.roomFor(grid, this.x, best - this.height)) return;
    this.y = best - this.height;
    this.vy = 0;
    this.onGround = true;
  }

  /** Top of solid ground no more than `within` px under the feet (where a slope runs out onto flat ground). */
  private groundBelow(grid: LevelGrid, within: number): number | undefined {
    const ts = grid.tileSize;
    const row = Math.floor((this.bottom + within) / ts);
    const top = row * ts;
    if (top < this.bottom - EPS || top > this.bottom + within) return undefined;
    for (let c = Math.floor(this.x / ts); c <= Math.floor((this.x + this.params.width - EPS) / ts); c++)
      if (grid.kindAt(c, row) === 'solid') return top;
    return undefined;
  }

  /**
   * A ledge in front of her (the way she faces) that she can pull up onto. From the ground: its top higher than a
   * step and within `mantleReach`. In the air: its edge between her head and her waist. There must be room to
   * stand on it and room above her to get up there.
   */
  private tryMantle(grid: LevelGrid, fromGround: boolean): boolean {
    const p = this.params;
    const ts = grid.tileSize;
    const d = this.facing;
    const front = d > 0 ? Math.floor((this.x + p.width + 1) / ts) : Math.floor((this.x - 1) / ts);
    const gap = d > 0 ? front * ts - (this.x + p.width) : this.x - (front + 1) * ts;
    if (gap > 2) return false;
    // the highest edge in front of her body: a solid tile with free space above it
    let ledgeRow = -1;
    const lowest = Math.floor((this.bottom - EPS) / ts);
    for (let row = Math.floor((this.bottom - p.mantleReach - EPS) / ts); row <= lowest; row++) {
      if (grid.kindAt(front, row) === 'solid' && grid.kindAt(front, row - 1) !== 'solid') {
        ledgeRow = row;
        break;
      }
    }
    if (ledgeRow < 0) return false;
    const ledgeTop = ledgeRow * ts;
    const rise = this.bottom - ledgeTop;
    if (fromGround) {
      if (rise <= p.stepHeight + EPS || rise > p.mantleReach + EPS) return false;
    } else if (ledgeTop < this.y - 12 || ledgeTop > this.y + p.height * 0.5) {
      return false;
    }
    const toX = d > 0 ? front * ts + 2 : (front + 1) * ts - p.width - 2;
    const toY = ledgeTop - p.height;
    if (!this.roomFor(grid, toX, toY) || !this.roomFor(grid, this.x, toY)) return false;
    this.mantle = { fromX: this.x, fromY: this.y, toX, toY, t: 0 };
    this.vx = this.vy = 0;
    this.onGround = false;
    this.rising = false;
    this.jumpBuffer = 0;
    this.events.push('mantle');
    return true;
  }

  /** Pulls up: first the body rises along the wall, then she rolls forward onto the ledge. */
  private stepMantle(dt: number): void {
    const m = this.mantle!;
    m.t = Math.min(1, m.t + dt / this.params.mantleTime);
    const UP = 0.65;
    const ease = (k: number) => k * k * (3 - 2 * k);
    if (m.t < UP) {
      this.x = m.fromX;
      this.y = m.fromY + (m.toY - m.fromY) * ease(m.t / UP);
    } else {
      this.y = m.toY;
      this.x = m.fromX + (m.toX - m.fromX) * ease((m.t - UP) / (1 - UP));
    }
    if (m.t >= 1) {
      this.mantle = undefined;
      this.onGround = true;
      this.coyote = 0;
      this.events.push('land');
    }
  }

  private moveY(dy: number, grid: LevelGrid, oneWay: boolean): void {
    const ts = grid.tileSize;
    const prevBottom = this.bottom;
    this.onGround = false;
    this.y += dy;
    const left = Math.floor(this.x / ts);
    const right = Math.floor((this.x + this.params.width - EPS) / ts);

    if (dy > 0) {
      const row = Math.floor((this.bottom - EPS) / ts);
      const rowTop = row * ts;
      for (let c = left; c <= right; c++) {
        const k = grid.kindAt(c, row);
        const ledge = oneWay && (k === 'platform' || grid.isLadderTop(c, row)) && prevBottom <= rowTop + EPS;
        if (k === 'solid' || ledge) {
          this.y = rowTop - this.height;
          this.vy = 0;
          this.onGround = true;
          return;
        }
      }
    } else if (dy < 0) {
      const row = Math.floor(this.y / ts);
      for (let c = left; c <= right; c++) {
        if (grid.kindAt(c, row) !== 'solid') continue;
        this.y = (row + 1) * ts;
        this.vy = 0;
        this.rising = false;
        return;
      }
    }
  }
}

function approach(value: number, target: number, delta: number): number {
  return value < target ? Math.min(value + delta, target) : Math.max(value - delta, target);
}
