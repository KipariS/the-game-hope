// Fire in the fireplace and the stove (tools/art/make_props.py draws the flames), its warm glow, and smoke from
// the chimney while anything burns.
import Phaser from 'phaser';
import fireUrl from '../../assets/sprites/props/fire_40x44_6f.png';
import { FireLight } from './lighting';

const FIRE = 'prop-fire';
const GLOW = 'fire-glow';

export function preloadFire(scene: Phaser.Scene): void {
  scene.load.spritesheet(FIRE, fireUrl, { frameWidth: 40, frameHeight: 44 });
}

function createFireAssets(scene: Phaser.Scene): void {
  if (!scene.anims.exists('fire-burn')) {
    scene.anims.create({ key: 'fire-burn', frames: scene.anims.generateFrameNumbers(FIRE, { start: 0, end: 5 }), frameRate: 10, repeat: -1 });
  }
  if (!scene.textures.exists(GLOW)) {
    // a soft half-round light in stepped rings (pixel style, no smooth gradient), cut flat at the floor line
    // so it never shines into the earth under the house
    const size = 128;
    const c = size / 2;
    const g = scene.make.graphics({}, false);
    for (let r = c, i = 0; r > 4; r -= 8, i++) {
      g.fillStyle(0xf6c66b, 0.08 + i * 0.012);
      for (let y = Math.ceil(c - r); y <= c + 2; y++) {
        const half = Math.floor(Math.sqrt(Math.max(0, r * r - (y - c) * (y - c))));
        g.fillRect(c - half, y, half * 2, 1);
      }
    }
    g.generateTexture(GLOW, size, c + 3);
    g.destroy();
  }
}

/** Flames + glow at a hearth. `small`: seen through the stove's fire door. */
export class Fire {
  private readonly flames: Phaser.GameObjects.Sprite;
  private readonly glow: Phaser.GameObjects.Image;
  /** Real light on the lit objects around (the room, the heroine); the glow sprite stays for Canvas. */
  private readonly light: FireLight;
  private readonly lightLevel = { v: 0 };
  private readonly glowMax: number;
  private t = Math.random() * 10;

  constructor(scene: Phaser.Scene, x: number, y: number, depth: number, small = false) {
    createFireAssets(scene);
    this.flames = scene.add.sprite(x, y, FIRE, 0).setOrigin(0.5, 1).setDepth(depth).play('fire-burn');
    if (small) this.flames.setScale(0.5, 0.5);
    // bottom edge of the glow = the floor under the fire
    this.glow = scene.add
      .image(x, y + (small ? 26 : 1), GLOW)
      .setOrigin(0.5, 1)
      .setDepth(depth - 0.01)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(small ? 1.2 : 1.5);
    this.flames.anims.setProgress(Math.random());
    this.light = small ? new FireLight(scene, x, y + 10, 160, 0.6) : new FireLight(scene, x, y - 26, 300, 0.7);
    // with real light (WebGL) the painted glow only adds a soft haze in front of the firebox
    this.glowMax = scene.sys.renderer.type === Phaser.WEBGL ? 0.35 : 1;
    this.glow.setAlpha(this.glowMax);
  }

  /** Lit with a match: the flames grow from the embers. */
  ignite(scene: Phaser.Scene): void {
    const sy = this.flames.scaleY;
    this.flames.setScale(this.flames.scaleX, 0.1);
    this.glow.setAlpha(0);
    scene.tweens.add({ targets: this.flames, scaleY: sy, duration: 900, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: this.glow, alpha: this.glowMax, duration: 1200 });
    this.lightLevel.v = 0;
    scene.tweens.add({ targets: this.lightLevel, v: 1, duration: 1400, onUpdate: () => this.light.set(this.lightLevel.v) });
  }

  setVisible(on: boolean): void {
    this.flames.setVisible(on);
    this.glow.setVisible(on);
    if (!on) this.light.set(0);
    else if (this.lightLevel.v === 0) this.light.set((this.lightLevel.v = 1));
    else this.light.set(this.lightLevel.v);
  }

  /** The glow breathes with the flames. */
  update(dt: number): void {
    this.t += dt;
    this.light.update(dt);
    if (this.glow.alpha > 0.5 * this.glowMax) this.glow.setAlpha(this.glowMax * (0.85 + 0.15 * Math.sin(this.t * 9) * Math.sin(this.t * 2.3)));
  }
}

/** Grey puffs rising from the chimney and drifting with the wind, while `burning`. */
export class ChimneySmoke {
  private puffs: { img: Phaser.GameObjects.Arc; vx: number; vy: number; life: number; age: number }[] = [];
  private next = 0;
  burning = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly depth: number,
  ) {}

  update(dt: number): void {
    this.next -= dt;
    if (this.burning && this.next <= 0) {
      this.next = 0.35 + Math.random() * 0.25;
      const shade = Phaser.Utils.Array.GetRandom([0x6e5850, 0x93776a, 0x4f3f3a]) as number;
      const img = this.scene.add.circle(this.x + Phaser.Math.Between(-4, 4), this.y, Phaser.Math.Between(5, 8), shade, 0.75).setDepth(this.depth);
      this.puffs.push({ img, vx: -Phaser.Math.FloatBetween(14, 26), vy: -Phaser.Math.FloatBetween(26, 38), life: Phaser.Math.FloatBetween(3.5, 5), age: 0 });
    }
    this.puffs = this.puffs.filter((p) => {
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        p.img.destroy();
        return false;
      }
      p.img.x += p.vx * dt;
      p.img.y += p.vy * dt;
      p.img.setScale(1 + k * 2.2);
      p.img.setAlpha(0.7 * (1 - k));
      return true;
    });
  }
}
