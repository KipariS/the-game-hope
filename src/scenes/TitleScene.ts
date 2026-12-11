import Phaser from 'phaser';
import { BUILD_ID, UI_SCALE } from '../config';

// The title screen is drawn in the old 480×270 layout and zoomed to the real resolution.
const GAME_WIDTH = 480;
const GAME_HEIGHT = 270;
import { t } from '../content';
import { services } from '../services';

const FONT = 'monospace';

/** Title screen: a ruined city at night, a blinking radio light and the game name. */
export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create(): void {
    this.cameras.main.setZoom(UI_SCALE).centerOn(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    // Render text at full resolution so it stays sharp after the zoom.
    const sharpText = (obj: Phaser.GameObjects.GameObject) => {
      if (obj instanceof Phaser.GameObjects.Text) obj.setResolution(UI_SCALE);
    };
    this.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, sharpText);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, sharpText));
    this.drawCity();
    this.addAsh();

    this.add
      .text(GAME_WIDTH / 2, 42, t('game.title'), { fontFamily: FONT, fontSize: '16px', color: '#e8d9b0' })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, 58, t('game.part'), { fontFamily: FONT, fontSize: '8px', color: '#c9a45c' })
      .setOrigin(0.5);
    this.add
      .text(GAME_WIDTH / 2, 72, t('game.subtitle'), { fontFamily: FONT, fontSize: '8px', color: '#7f8ea3' })
      .setOrigin(0.5);

    const prompt = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 22, t('title.pressAnyKey'), { fontFamily: FONT, fontSize: '8px', color: '#c9c2a8' })
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.2, duration: 700, yoyo: true, repeat: -1 });

    this.add
      .text(GAME_WIDTH - 2, GAME_HEIGHT - 2, `${t('build.label')} ${BUILD_ID}`, { fontFamily: FONT, fontSize: '8px', color: '#3a4352' })
      .setOrigin(1, 1);

    const start = () => {
      services.analytics.track('title_start_pressed');
      this.scene.start('Level');
    };
    this.input.keyboard?.once('keydown', start);
    this.input.once('pointerdown', start);

    services.analytics.track('title_shown', { build: BUILD_ID });
  }

  /** Placeholder art drawn in code; real pixel art replaces it later. */
  private drawCity(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(0x0b0d12, 0x0b0d12, 0x1c2433, 0x1c2433, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Far skyline
    const rnd = new Phaser.Math.RandomDataGenerator(['hope']);
    g.fillStyle(0x161c28, 1);
    for (let x = 0; x < GAME_WIDTH; x += rnd.between(14, 26)) {
      const h = rnd.between(40, 90);
      g.fillRect(x, GAME_HEIGHT - 30 - h, rnd.between(12, 24), h);
    }
    // Near ruins
    g.fillStyle(0x0f131b, 1);
    for (let x = -6; x < GAME_WIDTH; x += rnd.between(22, 40)) {
      const h = rnd.between(20, 55);
      const w = rnd.between(18, 34);
      g.fillRect(x, GAME_HEIGHT - 30 - h, w, h);
      g.fillTriangle(x, GAME_HEIGHT - 30 - h, x + w, GAME_HEIGHT - 30 - h, x + w, GAME_HEIGHT - 30 - h - rnd.between(0, 10));
    }
    // Ground
    g.fillStyle(0x090b10, 1);
    g.fillRect(0, GAME_HEIGHT - 30, GAME_WIDTH, 30);

    // Shelter window with the radio light
    g.fillStyle(0x3b2a16, 1);
    g.fillRect(40, GAME_HEIGHT - 24, 20, 8);
    const light = this.add.rectangle(50, GAME_HEIGHT - 20, 2, 2, 0xff5a3c);
    this.tweens.add({ targets: light, alpha: 0, duration: 400, yoyo: true, repeat: -1, repeatDelay: 900 });
  }

  /** Slowly falling ash. */
  private addAsh(): void {
    for (let i = 0; i < 40; i++) {
      const p = this.add.rectangle(
        Phaser.Math.Between(0, GAME_WIDTH),
        Phaser.Math.Between(-GAME_HEIGHT, GAME_HEIGHT),
        1,
        1,
        0x8a8f99,
        Phaser.Math.FloatBetween(0.2, 0.7),
      );
      this.tweens.add({
        targets: p,
        y: GAME_HEIGHT + 4,
        x: p.x + Phaser.Math.Between(-20, 20),
        duration: Phaser.Math.Between(6000, 12000),
        repeat: -1,
        onRepeat: () => {
          p.y = -4;
        },
      });
    }
  }
}
