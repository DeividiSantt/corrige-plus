import { findCornerMarkers, scoreOrientationCandidates, SHEET_ROTATIONS, type OrientationDecision, type SheetRotation } from "./sheet-orientation";

const ORIENTATION_SAMPLE_EDGE = 900;

type BarcodeResult = { boundingBox: { x: number; y: number; width: number; height: number } };
type BarcodeDetectorInstance = { detect(source: CanvasImageSource): Promise<BarcodeResult[]> };
type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorInstance;

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("O arquivo não é uma imagem válida.")); };
    image.src = url;
  });
}

function rotatedCanvas(image: HTMLImageElement, rotation: SheetRotation, maxEdge: number) {
  const swap = rotation === 90 || rotation === 270;
  const naturalWidth = swap ? image.naturalHeight : image.naturalWidth;
  const naturalHeight = swap ? image.naturalWidth : image.naturalHeight;
  const scale = Math.min(1, maxEdge / Math.max(naturalWidth, naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Não foi possível analisar esta imagem neste navegador.");
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  const drawWidth = swap ? canvas.height : canvas.width;
  const drawHeight = swap ? canvas.width : canvas.height;
  context.drawImage(image, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
  return canvas;
}

function grayscale(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Não foi possível analisar esta imagem neste navegador.");
  const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
  const values = new Uint8Array(width * height);
  for (let i = 0; i < values.length; i += 1) {
    const offset = i * 4;
    values[i] = Math.round(data[offset] * 0.299 + data[offset + 1] * 0.587 + data[offset + 2] * 0.114);
  }
  return { values, width, height };
}

function getBarcodeDetector() {
  const constructor = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
  if (!constructor) return null;
  try { return new constructor({ formats: ["qr_code"] }); } catch { return null; }
}

async function qrAtExpectedHeader(canvas: HTMLCanvasElement, detector: BarcodeDetectorInstance | null) {
  if (!detector) return false;
  try {
    const codes = await detector.detect(canvas);
    return codes.some(({ boundingBox }) => {
      const centerX = (boundingBox.x + boundingBox.width / 2) / canvas.width;
      const centerY = (boundingBox.y + boundingBox.height / 2) / canvas.height;
      return centerX > 0.52 && centerY < 0.43;
    });
  } catch {
    return false;
  }
}

export async function detectAnswerSheetOrientation(file: File): Promise<OrientationDecision> {
  const image = await loadImage(file);
  const detector = getBarcodeDetector();
  const layouts: Partial<Record<SheetRotation, ReturnType<typeof findCornerMarkers>>> = {};
  const qrHints: Partial<Record<SheetRotation, boolean>> = {};
  for (const rotation of SHEET_ROTATIONS) {
    const canvas = rotatedCanvas(image, rotation, ORIENTATION_SAMPLE_EDGE);
    const sample = grayscale(canvas);
    layouts[rotation] = findCornerMarkers(sample.values, sample.width, sample.height);
    qrHints[rotation] = await qrAtExpectedHeader(canvas, detector);
  }
  return scoreOrientationCandidates(layouts, qrHints);
}

export async function rotateImageFile(file: File, rotation: SheetRotation) {
  const image = await loadImage(file);
  const canvas = rotatedCanvas(image, rotation, Math.max(image.naturalWidth, image.naturalHeight));
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Não foi possível girar a imagem.")), type, 0.95);
  });
  return new File([blob], file.name, { type, lastModified: file.lastModified });
}

// A leitura por IA reduz a imagem internamente; enviar a foto inteira do
// celular (4000 px, vários MB) só deixa o upload e a leitura mais lentos.
export const UPLOAD_MAX_EDGE = 2048;

export async function normalizeImageFile(file: File, rotation: SheetRotation) {
  const image = await loadImage(file);
  const canvas = rotatedCanvas(image, rotation, UPLOAD_MAX_EDGE);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Não foi possível preparar a imagem.")), "image/jpeg", 0.9);
  });
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified });
}
