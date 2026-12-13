export type SheetRotation = 0 | 90 | 180 | 270;

export type MarkerLayout = {
  confidence: number;
  widthToHeight: number;
  answerGridBelowHeader: boolean | null;
};

export type RotationCandidate = {
  rotation: SheetRotation;
  score: number;
};

export type OrientationDecision =
  | { status: "automatic"; rotation: SheetRotation; confidence: number }
  | { status: "manual"; candidates: RotationCandidate[] };

const ROTATIONS: SheetRotation[] = [0, 90, 180, 270];

function otsuThreshold(gray: Uint8Array) {
  const histogram = new Uint32Array(256);
  for (const value of gray) histogram[value] += 1;
  const total = gray.length;
  let sum = 0;
  for (let value = 0; value < 256; value += 1) sum += value * histogram[value];
  let backgroundWeight = 0;
  let backgroundSum = 0;
  let bestVariance = -1;
  let threshold = 96;
  for (let value = 0; value < 256; value += 1) {
    backgroundWeight += histogram[value];
    if (!backgroundWeight) continue;
    const foregroundWeight = total - backgroundWeight;
    if (!foregroundWeight) break;
    backgroundSum += value * histogram[value];
    const backgroundMean = backgroundSum / backgroundWeight;
    const foregroundMean = (sum - backgroundSum) / foregroundWeight;
    const variance = backgroundWeight * foregroundWeight * (backgroundMean - foregroundMean) ** 2;
    if (variance > bestVariance) {
      bestVariance = variance;
      threshold = value;
    }
  }
  return Math.max(48, Math.min(190, threshold));
}

/** Finds the four filled registration squares without decoding or retaining QR contents. */
export function findCornerMarkers(gray: Uint8Array, width: number, height: number): MarkerLayout | null {
  if (width < 100 || height < 100 || gray.length !== width * height) return null;
  const threshold = otsuThreshold(gray);
  const integral = new Uint32Array((width + 1) * (height + 1));
  for (let y = 1; y <= height; y += 1) {
    let rowSum = 0;
    for (let x = 1; x <= width; x += 1) {
      if (gray[(y - 1) * width + x - 1] <= threshold) rowSum += 1;
      integral[y * (width + 1) + x] = integral[(y - 1) * (width + 1) + x] + rowSum;
    }
  }
  const darkPixels = (left: number, top: number, side: number) => {
    const stride = width + 1;
    const x1 = Math.max(0, left); const y1 = Math.max(0, top);
    const x2 = Math.min(width, left + side); const y2 = Math.min(height, top + side);
    if (x2 <= x1 || y2 <= y1) return 0;
    return integral[y2 * stride + x2] - integral[y1 * stride + x2] - integral[y2 * stride + x1] + integral[y1 * stride + x1];
  };
  const minimumSide = Math.max(5, Math.round(Math.min(width, height) * 0.012));
  const maximumSide = Math.min(36, Math.max(minimumSide, Math.round(Math.min(width, height) * 0.06)));
  const quadrants = [
    { left: 0, right: 0.47, top: 0, bottom: 0.47 },
    { left: 0.53, right: 1, top: 0, bottom: 0.47 },
    { left: 0, right: 0.47, top: 0.53, bottom: 1 },
    { left: 0.53, right: 1, top: 0.53, bottom: 1 },
  ];
  const markers = quadrants.map((quadrant) => {
    let best: { x: number; y: number; size: number; density: number; score: number } | null = null;
    const fromX = Math.floor(quadrant.left * width); const toX = Math.ceil(quadrant.right * width);
    const fromY = Math.floor(quadrant.top * height); const toY = Math.ceil(quadrant.bottom * height);
    for (let side = minimumSide; side <= maximumSide; side += 1) {
      const gap = Math.max(2, Math.round(side * 0.45));
      const outerSide = side + gap * 2;
      for (let cy = fromY + Math.floor(side / 2); cy < toY - Math.ceil(side / 2); cy += 2) {
        for (let cx = fromX + Math.floor(side / 2); cx < toX - Math.ceil(side / 2); cx += 2) {
          const left = cx - Math.floor(side / 2); const top = cy - Math.floor(side / 2);
          const density = darkPixels(left, top, side) / (side * side);
          if (density < 0.68) continue;
          const ringDensity = Math.max(0, darkPixels(left - gap, top - gap, outerSide) - darkPixels(left, top, side)) / (outerSide * outerSide - side * side);
          const score = density - ringDensity * 0.45;
          if (!best || score > best.score) best = { x: cx / width, y: cy / height, size: side, density, score };
        }
      }
    }
    return best;
  });
  if (markers.some((marker) => !marker || marker.score < 0.52)) return null;
  const queue = new Int32Array(gray.length);
  const circleComponents: { x: number; y: number; size: number }[] = [];

  // Answer alternatives are printed as repeated hollow circles below the header.
  // This asymmetry provides an orientation signal even when a QR is absent.
  const circleThreshold = Math.min(170, Math.max(threshold, 135));
  const secondVisited = new Uint8Array(gray.length);
  for (let start = 0; start < gray.length; start += 1) {
    if (secondVisited[start] || gray[start] > circleThreshold) continue;
    let head = 0; let tail = 0;
    queue[tail++] = start; secondVisited[start] = 1;
    let minX = width; let minY = height; let maxX = 0; let maxY = 0;
    while (head < tail) {
      const index = queue[head++];
      const x = index % width; const y = Math.floor(index / width);
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const next = ny * width + nx;
        if (!secondVisited[next] && gray[next] <= circleThreshold) { secondVisited[next] = 1; if (tail < queue.length) queue[tail++] = next; }
      }
    }
    if (tail > 1500) continue;
    const boxWidth = maxX - minX + 1; const boxHeight = maxY - minY + 1;
    const area = boxWidth * boxHeight; const density = tail / area;
    const aspect = boxWidth / boxHeight;
    if (boxWidth >= 5 && boxWidth <= 36 && boxHeight >= 5 && boxHeight <= 36 && aspect >= 0.72 && aspect <= 1.38 && density >= 0.12 && density <= 0.58) {
      circleComponents.push({ x: (minX + maxX) / 2 / width, y: (minY + maxY) / 2 / height, size: (boxWidth + boxHeight) / 2 });
    }
  }

  const detectedMarkers = markers as NonNullable<(typeof markers)[number]>[];
  const left = (detectedMarkers[0].x + detectedMarkers[2].x) / 2;
  const right = (detectedMarkers[1].x + detectedMarkers[3].x) / 2;
  const top = (detectedMarkers[0].y + detectedMarkers[1].y) / 2;
  const bottom = (detectedMarkers[2].y + detectedMarkers[3].y) / 2;
  const horizontalSpan = right - left;
  const verticalSpan = bottom - top;
  if (horizontalSpan < 0.45 || verticalSpan < 0.45) return null;
  const sizes = detectedMarkers.map((marker) => marker.size);
  const meanSize = sizes.reduce((sum, size) => sum + size, 0) / sizes.length;
  const sizeDeviation = sizes.reduce((sum, size) => sum + Math.abs(size - meanSize), 0) / sizes.length / meanSize;
  const density = detectedMarkers.reduce((sum, marker) => sum + marker.density, 0) / detectedMarkers.length;
  const markerScore = detectedMarkers.reduce((sum, marker) => sum + marker.score, 0) / detectedMarkers.length;
  const confidence = Math.max(0, Math.min(1, 0.65 + density * 0.2 + markerScore * 0.15 - sizeDeviation * 0.5));
  let upperCircles = 0; let lowerCircles = 0;
  for (const circle of circleComponents) {
    const x = (circle.x - left) / horizontalSpan;
    const y = (circle.y - top) / verticalSpan;
    if (x < 0.08 || x > 0.92) continue;
    if (y > 0.1 && y < 0.44) upperCircles += 1;
    if (y > 0.56 && y < 0.92) lowerCircles += 1;
  }
  const largestGridHalf = Math.max(upperCircles, lowerCircles);
  const smallestGridHalf = Math.min(upperCircles, lowerCircles);
  const answerGridBelowHeader = largestGridHalf < 36 || smallestGridHalf > largestGridHalf * 0.5
    ? null
    : lowerCircles > upperCircles;
  return { confidence, widthToHeight: (horizontalSpan * width) / (verticalSpan * height), answerGridBelowHeader };
}

/** QR location is used only as an orientation cue; decoded text is intentionally discarded. */
export function scoreOrientationCandidates(
  layouts: Partial<Record<SheetRotation, MarkerLayout | null>>,
  qrTopRight: Partial<Record<SheetRotation, boolean>> = {},
): OrientationDecision {
  const candidates = ROTATIONS.map((rotation) => {
    const layout = layouts[rotation];
    if (!layout || layout.widthToHeight <= 0) return { rotation, score: 0 };
    const portrait = layout.widthToHeight < 1;
    const pageRatioScore = portrait
      ? Math.max(0, 1 - Math.abs(layout.widthToHeight - 0.72) / 0.45)
      : Math.max(0, 1 - Math.abs(1 / layout.widthToHeight - 0.72) / 0.45);
    const layoutDirectionScore = layout.answerGridBelowHeader === null ? 0 : layout.answerGridBelowHeader ? 0.24 : 0;
    return { rotation, score: layout.confidence * (portrait ? 0.68 : 0.34) + pageRatioScore * 0.18 + layoutDirectionScore + (qrTopRight[rotation] ? 0.45 : 0) };
  }).sort((first, second) => second.score - first.score);
  const [best, runnerUp] = candidates;
  if (best.score >= 0.68 && best.score - runnerUp.score >= 0.18) {
    return { status: "automatic", rotation: best.rotation, confidence: Math.min(1, best.score) };
  }
  return { status: "manual", candidates };
}

export const SHEET_ROTATIONS = ROTATIONS;
