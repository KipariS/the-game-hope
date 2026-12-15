// The window where the player names the family dog (at the family photo). A pixel frame in the middle of the screen:
// what is on the photo, the question, a line with a blinking caret and two buttons.
//
// Typing goes into a hidden HTML <input>: so any keyboard layout works (Russian too), and on a phone the
// on-screen keyboard comes up. While the window is open the game does not capture keys (W, A, S, D, E...).
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { t } from '../../content';
import { cleanDogName, DOG_NAME_MAX, typingDogName } from '../../core/dogName';
import { drawFrame, P, UI, UI_FONT } from './pixelUi';

const W = 760;
const DEPTH = 30;

export interface NamePromptOptions {
  touch: boolean;
  /** A name she remembered (already cleaned). */
  onName: (name: string) => void;
  /** Closed without a name. */
  onLater: () => void;
}

export class NamePrompt {
  private readonly box: Phaser.GameObjects.Container;
  private readonly input: HTMLInputElement;
  private readonly field: Phaser.GameObjects.Text;
  private readonly hint: Phaser.GameObjects.Text;
  private readonly caretTimer: Phaser.Time.TimerEvent;
  private caretOn = true;
  private done = false;

  constructor(private readonly scene: Phaser.Scene, private readonly o: NamePromptOptions) {
    const kb = scene.input.keyboard;
    kb?.disableGlobalCapture(); // let the letters reach the text field

    const style = { fontFamily: UI_FONT, color: UI.text, lineSpacing: 10 };
    const title = scene.add.text(0, 0, t('dogname.title'), { ...style, fontSize: '20px', color: UI.gold }).setOrigin(0.5, 0);
    const body = scene.add.text(0, 0, t('dogname.text'), { ...style, fontSize: '14px', wordWrap: { width: W - 26 * P } }).setOrigin(0.5, 0);
    this.field = scene.add.text(0, 0, '', { ...style, fontSize: '24px', color: '#ffe2a0' }).setOrigin(0.5, 0);
    this.hint = scene.add.text(0, 0, '', { ...style, fontSize: '12px', color: UI.textDim }).setOrigin(0.5, 0);
    const ok = this.button(t(o.touch ? 'dogname.ok.touch' : 'dogname.ok'), () => this.confirm());
    const later = this.button(t(o.touch ? 'dogname.later.touch' : 'dogname.later'), () => this.later());

    // lay it out top to bottom
    let y = 8 * P;
    title.setY(y);
    y += title.height + 5 * P;
    body.setY(y);
    y += body.height + 6 * P;
    const lineY = y;
    this.field.setY(y + 3 * P);
    y += 14 * P;
    this.hint.setY(y);
    y += this.hint.height + 6 * P;
    ok.setPosition(-W / 4 + 10 * P, y);
    later.setPosition(W / 4 - 10 * P, y);
    y += 16 * P;
    const h = Math.ceil(y / P) * P;

    const g = scene.add.graphics();
    drawFrame(g, -W / 2, 0, W, h, { accent: 'rare' });
    // the line she writes on
    const lw = 64 * P;
    g.fillStyle(0x0b0d12, 0.6).fillRect(-lw / 2, lineY, lw, 12 * P);
    g.fillStyle(0x93776a, 1).fillRect(-lw / 2, lineY + 12 * P, lw, P);

    const shade = scene.add.rectangle(-GAME_WIDTH / 2, -(GAME_HEIGHT - h) / 2, GAME_WIDTH, GAME_HEIGHT, 0x0b0d12, 0.55).setOrigin(0);
    shade.setInteractive().on('pointerdown', () => this.focus());
    this.box = scene.add
      .container(GAME_WIDTH / 2, Math.round((GAME_HEIGHT - h) / 2), [shade, g, title, body, this.field, this.hint, ok, later])
      .setScrollFactor(0)
      .setDepth(DEPTH)
      .setAlpha(0);
    scene.tweens.add({ targets: this.box, alpha: 1, duration: 200 });

    // the hidden text field
    const input = (this.input = document.createElement('input'));
    input.type = 'text';
    input.maxLength = DOG_NAME_MAX * 2;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.setAttribute('autocapitalize', 'words');
    input.setAttribute('aria-label', t('dogname.title'));
    // font-size 16px: iOS does not zoom the page in; it sits under the game, invisible
    Object.assign(input.style, { position: 'fixed', left: '0', bottom: '0', width: '1px', height: '1px', opacity: '0', fontSize: '16px', border: '0', padding: '0' });
    input.addEventListener('input', this.onInput);
    input.addEventListener('keydown', this.onKey);
    document.body.appendChild(input);
    this.focus();

    this.caretTimer = scene.time.addEvent({ delay: 450, loop: true, callback: () => ((this.caretOn = !this.caretOn), this.redraw()) });
    this.redraw();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.close());
  }

  /** A small framed button; a tap or click acts. */
  private button(label: string, act: () => void): Phaser.GameObjects.Container {
    const text = this.scene.add.text(0, 0, label, { fontFamily: UI_FONT, fontSize: '14px', color: UI.text }).setOrigin(0.5, 0.5);
    const w = Math.ceil((text.width + 12 * P) / P) * P;
    const h = 12 * P;
    const g = this.scene.add.graphics();
    drawFrame(g, -w / 2, -h / 2, w, h, { accent: 'info', rivets: false });
    text.setY(P);
    const c = this.scene.add.container(0, 0, [g, text]).setSize(w, h);
    c.setInteractive({ useHandCursor: true }).on('pointerdown', (_p: unknown, _x: number, _y: number, e: Phaser.Types.Input.EventData) => {
      e.stopPropagation();
      act();
    });
    return c;
  }

  private focus(): void {
    // a tap is a user gesture: on phones that is what lets the keyboard come up
    this.input.focus({ preventScroll: true });
  }

  private readonly onInput = (): void => {
    const v = typingDogName(this.input.value);
    if (v !== this.input.value) this.input.value = v;
    this.hint.setText('');
    this.redraw();
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      this.confirm();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      this.later();
    }
  };

  private redraw(): void {
    this.field.setText(this.input.value + (this.caretOn ? '_' : ' '));
  }

  private confirm(): void {
    const name = cleanDogName(this.input.value);
    if (!name) {
      this.hint.setText(t('dogname.empty'));
      this.scene.tweens.add({ targets: this.field, x: 6, duration: 50, yoyo: true, repeat: 2 });
      this.focus();
      return;
    }
    this.close();
    this.o.onName(name);
  }

  private later(): void {
    this.close();
    this.o.onLater();
  }

  private close(): void {
    if (this.done) return;
    this.done = true;
    this.caretTimer.remove();
    this.input.removeEventListener('input', this.onInput);
    this.input.removeEventListener('keydown', this.onKey);
    this.input.blur();
    this.input.remove();
    const kb = this.scene.input.keyboard;
    if (kb) {
      kb.enableGlobalCapture();
      kb.resetKeys(); // letters typed in the field must not act in the game afterwards
    }
    const box = this.box;
    this.scene.tweens.add({ targets: box, alpha: 0, duration: 150, onComplete: () => box.destroy() });
  }
}
