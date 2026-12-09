import { describe, expect, it } from "vitest";
import { findCornerMarkers, scoreOrientationCandidates } from "./sheet-orientation";

function syntheticSheet(width: number, height: number, includeAnswerGrid = false, perspective = false) {
  const pixels = new Uint8Array(width * height).fill(240);
  const side = Math.max(7, Math.round(Math.min(width, height) * 0.025));
  const positions = perspective
    ? [[0.08, 0.07], [0.91, 0.11], [0.12, 0.91], [0.86, 0.88]]
    : [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]];
  for (const [px, py] of positions) {
    const left = Math.round(px * width - side / 2);
    const top = Math.round(py * height - side / 2);
    for (let y = top; y < top + side; y += 1) {
      for (let x = left; x < left + side; x += 1) pixels[y * width + x] = 8;
    }
  }
  if (includeAnswerGrid) {
    for (let row = 0; row < 7; row += 1) for (let column = 0; column < 6; column += 1) {
      const cx = Math.round((0.3 + column * 0.08) * width);
      const cy = Math.round((0.62 + row * 0.045) * height);
      for (let y = cy - 5; y <= cy + 5; y += 1) for (let x = cx - 5; x <= cx + 5; x += 1) {
        if (Math.abs(Math.hypot(x - cx, y - cy) - 4) < 1) pixels[y * width + x] = 8;
      }
    }
  }
  return pixels;
}

function rotate180(input: Uint8Array, width: number, height: number) {
  const output = new Uint8Array(input.length);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    output[(height - 1 - y) * width + width - 1 - x] = input[y * width + x];
  }
  return output;
}

describe("answer-sheet orientation", () => {
  it("detects four solid corner markers and the expected portrait geometry", () => {
    const layout = findCornerMarkers(syntheticSheet(360, 500), 360, 500);
    expect(layout).not.toBeNull();
    expect(layout!.widthToHeight).toBeCloseTo(0.72, 1);
    expect(layout!.confidence).toBeGreaterThan(0.8);
  });

  it("still recognizes marker geometry with a mild perspective skew", () => {
    const layout = findCornerMarkers(syntheticSheet(360, 500, false, true), 360, 500);
    expect(layout).not.toBeNull();
    expect(layout!.widthToHeight).toBeGreaterThan(0.6);
    expect(layout!.widthToHeight).toBeLessThan(0.85);
  });

  it("refuses to guess between rotations when QR gives no reliable direction cue", () => {
    const portrait = { confidence: 0.92, widthToHeight: 0.72, answerGridBelowHeader: null };
    const decision = scoreOrientationCandidates({ 0: portrait, 90: null, 180: portrait, 270: null });
    expect(decision.status).toBe("manual");
  });

  it("uses the QR position only as a tie-breaker for the expected upright layout", () => {
    const portrait = { confidence: 0.92, widthToHeight: 0.72, answerGridBelowHeader: null };
    const decision = scoreOrientationCandidates(
      { 0: portrait, 90: null, 180: portrait, 270: null },
      { 0: true, 180: false },
    );
    expect(decision).toMatchObject({ status: "automatic", rotation: 0 });
  });

  it("chooses the right quarter-turn for a landscape photo when QR is found", () => {
    const portrait = { confidence: 0.9, widthToHeight: 0.72, answerGridBelowHeader: null };
    expect(scoreOrientationCandidates(
      { 0: null, 90: portrait, 180: null, 270: portrait },
      { 90: true },
    )).toMatchObject({ status: "automatic", rotation: 90 });
  });

  it("does not infer a page from missing or weak markers", () => {
    expect(findCornerMarkers(new Uint8Array(360 * 500).fill(220), 360, 500)).toBeNull();
    const weak = new Uint8Array(360 * 500).fill(220);
    for (let i = 0; i < 12; i += 1) weak[(5 + i) * 360 + 5] = 0;
    expect(findCornerMarkers(weak, 360, 500)).toBeNull();
  });

  it("uses the bubble-grid position to resolve 0° versus 180° without relying on QR", () => {
    const upright = syntheticSheet(360, 500, true);
    const upsideDown = rotate180(upright, 360, 500);
    const uprightLayout = findCornerMarkers(upright, 360, 500)!;
    const upsideDownLayout = findCornerMarkers(upsideDown, 360, 500)!;
    expect(uprightLayout.answerGridBelowHeader).toBe(true);
    expect(upsideDownLayout.answerGridBelowHeader).toBe(false);
    expect(scoreOrientationCandidates({ 0: uprightLayout, 90: null, 180: upsideDownLayout, 270: null }))
      .toMatchObject({ status: "automatic", rotation: 0 });
  });
});
