// Notices in the game world and on screen, all in the same pixel frame (pixelUi.ts):
//  - SpeechBubble: what Нора sees or thinks, over her head, with an icon; the text types itself out.
//  - ActionPrompt: "[E] открыть" over the thing she can use; it pops in and bobs gently. A tap on it acts.
//  - showPlaceBanner: the name of the room she walks into, at the top of the screen.
import Phaser from 'phaser';
import { drawFrame, drawIcon, keyCap, P, UI, UI_FONT, type Accent, type IconName } from './pixelUi';

const PAD = 5 * P;
const ICON = 8 * P;
const TAIL = 5 * P;
const DEPTH = 9;

/** "E — войти в дом" -> key "E", label "войти в дом". Touch strings ("Нажми, чтобы войти") have no key. */
export function splitKeyLabel(s: string): { key?: string; label: string } {
  const m = /^(\S{1,5})\s+—\s+(.+)$/s.exec(s);
  return m ? { key: m[1], label: m[2] } : { label: s };
}

/** Lays text out once with word wrap, so the typewriter never reflows half-typed words. */
function wrapped(text: Phaser.GameObjects.Text, line: string, width: number): string {
  text.setWordWrapWidth(width);
  const lines = text.getWrappedText(line);
  text.setWordWrapWidth(null as unknown as number);
  return lines.join('\n');
}

export class SpeechBubble {
  readonly box: Phaser.GameObjects.Container;
  private readonly timer: Phaser.Time.TimerEvent;
  private gone = false;

  /** `x, y` = the point the tail touches (above her head). Move it with `moveTo`. */
  constructor(private readonly scene: Phaser.Scene, line: string, opts: { icon?: IconName; accent?: Accent; onGone?: () => void } = {}) {
    const accent = opts.accent ?? 'look';
    const text = scene.add.text(0, 0, '', { fontFamily: UI_FONT, fontSize: '16px', color: UI.text, lineSpacing: 8 });
    const full = wrapped(text, line, 560);
    text.setText(full);
    const tw = Math.ceil(text.width / P) * P;
    const th = Math.ceil(text.height / P) * P;
    text.setText('');
    const iconW = opts.icon ? ICON + 4 * P : 0;
    const w = PAD * 2 + iconW + tw;
    const h = PAD * 2 + Math.max(th, ICON) + P;
    const x0 = -Math.round(w / 2 / P) * P;
    const y0 = -h - TAIL;
    const g = scene.add.graphics();
    drawFrame(g, x0, y0, w, h, { accent, tailX: -x0 });
    if (opts.icon) drawIcon(g, opts.icon, x0 + PAD, y0 + PAD + P, accent);
    text.setPosition(x0 + PAD + iconW, y0 + PAD + P);
    this.box = scene.add.container(0, 0, [g, text]).setDepth(DEPTH).setScale(0.4, 0.2).setAlpha(0);
    scene.tweens.add({ targets: this.box, scaleX: 1, scaleY: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    // typewriter: about 60 letters a second
    let shown = 0;
    this.timer = scene.time.addEvent({
      delay: 16,
      repeat: full.length,
      callback: () => {
        shown = Math.min(full.length, shown + 1);
        text.setText(full.slice(0, shown));
      },
    });
    scene.time.delayedCall(2600 + line.length * 45, () => this.dismiss(opts.onGone));
  }

  moveTo(x: number, y: number): void {
    this.box.setPosition(Math.round(x), Math.round(y));
  }

  dismiss(onGone?: () => void): void {
    if (this.gone) return;
    this.gone = true;
    this.timer.remove();
    this.scene.tweens.add({
      targets: this.box,
      alpha: 0,
      scaleY: 0.85,
      duration: 220,
      ease: 'Sine.easeIn',
      onComplete: () => {
        this.box.destroy();
        onGone?.();
      },
    });
  }

  /** Gone at once (a new bubble replaces it). */
  destroy(): void {
    this.gone = true;
    this.timer.remove();
    this.scene.tweens.killTweensOf(this.box);
    this.box.destroy();
  }
}

/** The "[E] осмотреть" plate over the thing she stands next to. */
export class ActionPrompt {
  private box?: Phaser.GameObjects.Container;
  private current = '';
  private baseX = 0;
  private baseY = 0;
  private t = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly onTap: () => void) {}

  /** Shows `text` with its tail at (x, y); the same text at the same spot just stays. */
  show(text: string, x: number, y: number): void {
    const id = `${text}@${Math.round(x)},${Math.round(y)}`;
    this.baseX = Math.round(x);
    this.baseY = Math.round(y);
    if (id === this.current && this.box) return;
    this.hide();
    this.current = id;
    const scene = this.scene;
    const { key, label } = splitKeyLabel(text);
    const parts: Phaser.GameObjects.GameObject[] = [];
    const g = scene.add.graphics();
    parts.push(g);
    const words = scene.add.text(0, 0, label, { fontFamily: UI_FONT, fontSize: '16px', color: UI.text });
    let lead = 0;
    let capH = ICON;
    let cap: ReturnType<typeof keyCap> | undefined;
    if (key) {
      cap = keyCap(scene, key);
      lead = cap.width + 3 * P;
      capH = cap.height;
    } else {
      lead = ICON + 3 * P;
    }
    const w = PAD * 2 + lead + Math.ceil(words.width / P) * P;
    const h = PAD * 2 + Math.max(capH, words.height) - 2 * P;
    const x0 = -Math.round(w / 2 / P) * P;
    const y0 = -h - TAIL;
    drawFrame(g, x0, y0, w, h, { accent: 'item', tailX: -x0, rivets: false, fillAlpha: 0.9 });
    const midY = y0 + h / 2;
    if (cap) {
      cap.box.setPosition(x0 + PAD, Math.round(midY - cap.height / 2));
      parts.push(cap.box);
    } else {
      drawIcon(g, 'hand', x0 + PAD, Math.round(midY - ICON / 2), 'item');
    }
    words.setPosition(x0 + PAD + lead, Math.round(midY - words.height / 2) + 1);
    parts.push(words);
    const box = (this.box = scene.add.container(this.baseX, this.baseY, parts).setDepth(DEPTH).setScale(0.6).setAlpha(0));
    box.setSize(w, h + TAIL);
    // hit area: the whole plate (container size is centred on its position)
    box.setInteractive(new Phaser.Geom.Rectangle(x0 + w / 2, y0 + (h + TAIL) / 2, w, h + TAIL), Phaser.Geom.Rectangle.Contains);
    box.on('pointerdown', () => this.onTap());
    scene.tweens.add({ targets: box, scale: 1, alpha: 1, duration: 180, ease: 'Back.easeOut' });
    this.t = 0;
  }

  hide(): void {
    if (!this.box) return;
    const box = this.box;
    this.box = undefined;
    this.current = '';
    box.disableInteractive();
    this.scene.tweens.add({ targets: box, alpha: 0, scale: 0.8, duration: 100, onComplete: () => box.destroy() });
  }

  get visible(): boolean {
    return !!this.box;
  }

  /** A gentle bob, in whole UI pixels so it stays crisp. */
  update(dt: number): void {
    if (!this.box) return;
    this.t += dt;
    this.box.setPosition(this.baseX, this.baseY - Math.round((Math.sin(this.t * 3) + 1) / 2) * P);
  }
}

/** The name of a place she walks into: a plate that slides down at the top of the screen, then leaves. */
export function showPlaceBanner(scene: Phaser.Scene, x: number, y: number, label: string): void {
  const text = scene.add.text(0, 0, label, { fontFamily: UI_FONT, fontSize: '24px', color: UI.text });
  const iconW = ICON + 4 * P;
  const w = PAD * 2 + iconW + Math.ceil(text.width / P) * P + 2 * P;
  const h = PAD * 2 + Math.max(ICON, text.height);
  const g = scene.add.graphics();
  const x0 = -Math.round(w / 2 / P) * P;
  drawFrame(g, x0, 0, w, h, { accent: 'place' });
  drawIcon(g, 'house', x0 + PAD, Math.round(h / 2 - ICON / 2), 'place');
  text.setPosition(x0 + PAD + iconW, Math.round(h / 2 - text.height / 2) + 2);
  // little ornaments on both sides
  g.fillStyle(UI.accent.place, 1);
  for (const sx of [x0 - 8 * P, x0 + w + 2 * P]) g.fillRect(sx, h / 2 - P, 6 * P, P).fillRect(sx + 2 * P, h / 2 - 2 * P, 2 * P, 3 * P);
  const box = scene.add.container(x, y - 20, [g, text]).setScrollFactor(0).setDepth(10).setAlpha(0);
  scene.tweens.chain({
    targets: box,
    tweens: [
      { y, alpha: 1, duration: 280, ease: 'Back.easeOut' },
      { alpha: 0, y: y - 10, delay: 1500, duration: 400, ease: 'Sine.easeIn' },
    ],
    onComplete: () => box.destroy(),
  });
}
