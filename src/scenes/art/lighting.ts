import Phaser from 'phaser';

/**
 * Dynamic light (Phaser 4 lights, WebGL only; on Canvas everything simply looks as before).
 *
 * Objects that take part are switched on with `lit(...)`. They are drawn as
 * picture × (ambient + every light that reaches them). Outside the ambient is white, so the street looks
 * exactly as painted; inside the house it is dimmer and cooler, and a burning hearth warms the room around it.
 * When the art gets normal maps (×2 art, later steps), the same lights will also shade its volumes.
 */
const AMBIENT_OUTSIDE = 0xffffff;
const AMBIENT_INSIDE = 0xb8aec4;

export class SceneLighting {
  private readonly ambient = { k: 0 };

  constructor(private readonly scene: Phaser.Scene) {
    scene.lights.enable().setAmbientColor(AMBIENT_OUTSIDE);
  }

  /** These objects react to the lights. */
  lit(...objects: (Phaser.GameObjects.GameObject & { setLighting(on: boolean): unknown })[]): void {
    for (const o of objects) o.setLighting(true);
  }

  /** Inside the house it is dimmer: the fire and the windows carry the room. */
  setInside(inside: boolean, instant = false): void {
    const target = inside ? 1 : 0;
    this.scene.tweens.killTweensOf(this.ambient);
    if (instant) this.apply(target);
    else
      this.scene.tweens.add({
        targets: this.ambient,
        k: target,
        duration: 350,
        ease: 'Sine.easeInOut',
        onUpdate: () => this.apply(this.ambient.k),
      });
  }

  private apply(k: number): void {
    this.ambient.k = k;
    const a = Phaser.Display.Color.IntegerToColor(AMBIENT_OUTSIDE);
    const b = Phaser.Display.Color.IntegerToColor(AMBIENT_INSIDE);
    const mix = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, 100, Math.round(k * 100));
    this.scene.lights.setAmbientColor(Phaser.Display.Color.GetColor(mix.r, mix.g, mix.b));
  }
}

/** A warm flickering light (a fire): off until `on`. */
export class FireLight {
  private readonly light: Phaser.GameObjects.Light;
  private t = Math.random() * 10;
  private level = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly radius: number,
    private readonly intensity: number,
  ) {
    this.light = scene.lights.addLight(x, y, radius, 0xff9a48, 0);
  }

  /** `level` 0..1: how much of the full light is on (a fire grows from the embers). */
  set(level: number): void {
    this.level = level;
    this.update(0);
  }

  update(dt: number): void {
    this.t += dt;
    const flicker = 0.9 + 0.1 * Math.sin(this.t * 9) * Math.sin(this.t * 2.3);
    this.light.setIntensity(this.intensity * this.level * flicker);
    this.light.setRadius(this.radius * (0.97 + 0.03 * Math.sin(this.t * 5.1)));
  }
}
