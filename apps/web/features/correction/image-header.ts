// Lê largura e altura direto do cabeçalho do arquivo, sem decodificar a foto.
// No iPhone, decodificar várias fotos de 12 MP (≈48 MB cada na memória) faz o
// Safari derrubar a aba e recarregar a página.

const HEADER_BYTES = 256 * 1024;

export function readImageSize(bytes: Uint8Array): { width: number; height: number } | null {
  // PNG: assinatura + chunk IHDR
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  // JPEG: percorre os segmentos até achar um SOFn
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const isStartOfFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) {
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      return { width, height };
    }
    offset += 2 + length;
  }
  return null;
}

export async function readImageFileSize(file: Blob) {
  const head = new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
  const size = readImageSize(head);
  if (size) return size;
  // Cabeçalho muito grande (EXIF com miniatura enorme): lê o arquivo inteiro,
  // ainda sem decodificar a imagem.
  if (file.size > HEADER_BYTES) return readImageSize(new Uint8Array(await file.arrayBuffer()));
  return null;
}
