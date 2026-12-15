// The small "Управление" plate in the top-right corner: key caps and what they do.
// Click its header or press H to fold it into one line; the choice is remembered in the settings.
import Phaser from 'phaser';
import { GAME_WIDTH } from '../../config';
import { t } from '../../content';
import { services } from '../../services';
import { drawFrame, keyCap, P, SPACE_BAR, UI, UI_FONT } from './pixelUi';

const MARGIN = 24;
const PAD = 4 * P;
const ROW = 26;
const FONT_PX = 12;
const ROW_FONT = `${FONT_PX}px`;
const DEPTH = 11;

/** Key caps for each line; the words come from strings.ru.json (controls.*). */
const ROWS: { keys: string[]; text: string }[] = [
  { keys: ['A', 'D'], text: 'controls.run' },
  { keys: [SPACE_BAR], text: 'controls.jump' },
  { keys: ['W', 'S'], text: 'controls.ladder' },
  { keys: ['S'], text: 'controls.crawl' },
  { keys: ['E'], text: 'controls.use' },
  { keys: ['F'], text: 'controls.attack' },
  { keys: ['Q'], text: 'controls.heal' },
  { keys: ['I'], text: 'controls.bag' },
  { keys: ['Esc'], text: 'controls.menu' },
];

export class ControlsPanel {
  private box?: Phaser.GameObjects.Container;
  private open: boolean;

  constructor(private readonly scene: Phaser.Scene, private readonly right = MARGIN) {
    this.open = services.settings.get().controlsOpen;
    this.build(false);
  }

  toggle(): void {
    this.open = !this.open;
    services.settings.set({ controlsOpen: this.open });
    this.build(true);
  }

  destroy(): void {
    this.box?.destroy();
  }

  private build(animate: boolean): void {
    const scene = this.scene;
    this.box?.destroy();
    const parts: Phaser.GameObjects.GameObject[] = [];
    const g = scene.add.graphics();
    parts.push(g);
    // header: "УПРАВЛЕНИЕ  [H] ▾"
    const title = scene.add.text(0, 0, t('controls.title'), { fontFamily: UI_FONT, fontSize: ROW_FONT, color: UI.gold });
    const hCap = keyCap(scene, 'H', FONT_PX);
    const arrow = scene.add.text(0, 0, this.open ? '-' : '+', { fontFamily: UI_FONT, fontSize: ROW_FONT, color: UI.textDim });
    parts.push(title, hCap.box, arrow);
    const rows: { caps: ReturnType<typeof keyCap>[]; text: Phaser.GameObjects.Text }[] = [];
    let capsW = 0;
    let textW = 0;
    if (this.open) {
      for (const r of ROWS) {
        const caps = r.keys.map((k) => keyCap(scene, k, FONT_PX));
        const text = scene.add.text(0, 0, t(r.text), { fontFamily: UI_FONT, fontSize: ROW_FONT, color: UI.text });
        capsW = Math.max(capsW, caps.reduce((s, c) => s + c.width + P, -P));
        textW = Math.max(textW, text.width);
        rows.push({ caps, text });
        parts.push(...caps.map((c) => c.box), text);
      }
    }
    const headW = title.width + 4 * P + hCap.width + 3 * P + arrow.width;
    const bodyW = capsW + 4 * P + textW;
    const w = Math.ceil((PAD * 2 + Math.max(headW, bodyW)) / P) * P;
    const headH = hCap.height;
    const h = PAD * 2 + headH + (this.open ? 3 * P + rows.length * ROW : 0) - P;
    drawFrame(g, 0, 0, w, h, { accent: 'item', fillAlpha: 0.88 });
    title.setPosition(PAD, PAD + (headH - title.height) / 2 + 1);
    arrow.setPosition(w - PAD - arrow.width, PAD + (headH - arrow.height) / 2 + 1);
    hCap.box.setPosition(arrow.x - 2 * P - hCap.width, PAD);
    if (this.open) {
      g.fillStyle(UI.band, 1).fillRect(PAD, PAD + headH + P, w - 2 * PAD, P);
      rows.forEach((r, i) => {
        const y = PAD + headH + 3 * P + i * ROW;
        let x = PAD;
        for (const c of r.caps) {
          c.box.setPosition(x, y);
          x += c.width + P;
        }
        r.text.setPosition(PAD + capsW + 4 * P, y + (r.caps[0].height - r.text.height) / 2 + 1);
      });
    }
    const x = GAME_WIDTH - this.right - w;
    const box = (this.box = scene.add.container(x, MARGIN, parts).setScrollFactor(0).setDepth(DEPTH));
    // the whole header line is the fold button
    const hit = scene.add.zone(0, 0, w, PAD * 2 + headH).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerdown', () => this.toggle());
    box.add(hit);
    if (animate) {
      box.setAlpha(0.4).setY(MARGIN - 6);
      scene.tweens.add({ targets: box, alpha: 1, y: MARGIN, duration: 160, ease: 'Sine.easeOut' });
    } else {
      box.setAlpha(0);
      scene.tweens.add({ targets: box, alpha: 1, duration: 400 });
    }
  }
}
