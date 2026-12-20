/**
 * SpeechBubble (spec §4.3).
 *
 * A speech bubble attached above a worker. Text is resolved from the
 * workflow state's bubble key via bubble-text.mjs — never invented or
 * randomized. The bubble is a child of the worker container, so it moves
 * with the worker and inherits the worker's depth.
 */
import { Phaser } from "../../infrastructure/phaser-runtime";
import { resolveBubbleText } from "../../domain/bubble-text.mjs";

const BUBBLE_MAX_WIDTH = 200;
const BUBBLE_PADDING = 9;
const BUBBLE_BG = 0x263b42;
const BUBBLE_STROKE = 0x8da1a1;

export class SpeechBubble {
  private container: Phaser.GameObjects.Container;
  private background: Phaser.GameObjects.Graphics;
  private text: Phaser.GameObjects.Text;
  private currentKey: string | null = null;

  constructor(
    private scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    private locale: "vi" | "en",
  ) {
    this.container = this.scene.add.container(0, -56);
    this.background = this.scene.add.graphics();
    // 14px: at overview zoom (~0.7x) this renders ~10px on screen. 11px
    // rendered ~8px and was unreadable in the real browser.
    this.text = this.scene.add
      .text(0, -BUBBLE_PADDING, "", {
        fontFamily: "Arial, sans-serif",
        fontSize: "14px",
        color: "#f5f0df",
        align: "center",
        wordWrap: { width: BUBBLE_MAX_WIDTH, useAdvancedWrap: true },
      })
      .setOrigin(0.5, 1);
    this.container.add([this.background, this.text]);
    this.container.setVisible(false);
    parent.add(this.container);
  }

  /** Show the text for a bubble key; an unknown or null key hides the bubble. */
  show(key: string | null): void {
    this.currentKey = key;
    if (!key) {
      this.hide();
      return;
    }
    const message = resolveBubbleText(key, this.locale);
    if (!message) {
      this.hide();
      return;
    }
    this.text.setText(message);
    const width = this.text.width + BUBBLE_PADDING * 2;
    const height = this.text.height + BUBBLE_PADDING * 2;
    const left = -width / 2;
    const top = -BUBBLE_PADDING - this.text.height - BUBBLE_PADDING;
    this.background.clear();
    this.background.fillStyle(BUBBLE_BG, 0.95);
    this.background.fillRoundedRect(left, top, width, height, 6);
    this.background.lineStyle(1, BUBBLE_STROKE, 0.6);
    this.background.strokeRoundedRect(left, top, width, height, 6);
    // Tail pointing down toward the worker's head.
    this.background.fillStyle(BUBBLE_BG, 0.95);
    this.background.fillTriangle(-5, -2, 5, -2, 0, 6);
    this.container.setVisible(true);
  }

  hide(): void {
    this.currentKey = null;
    this.container.setVisible(false);
  }

  /** Re-resolve the current key in a new language. */
  setLocale(locale: "vi" | "en"): void {
    this.locale = locale;
    if (this.currentKey) this.show(this.currentKey);
  }

  get visible(): boolean {
    return this.container.visible;
  }

  destroy(): void {
    this.container.destroy(true);
  }
}
