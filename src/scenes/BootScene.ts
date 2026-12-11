import Phaser from 'phaser';

/** Loads assets (none yet in M0) and hands over to the title screen. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    this.scene.start('Title');
  }
}
