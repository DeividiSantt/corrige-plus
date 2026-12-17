import { describe, expect, it } from "vitest";
import { readImageSize } from "./image-header";

describe("readImageSize", () => {
  it("lê o tamanho de um PNG", () => {
    const bytes = new Uint8Array(24);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const view = new DataView(bytes.buffer);
    view.setUint32(16, 1240);
    view.setUint32(20, 1754);
    expect(readImageSize(bytes)).toEqual({ width: 1240, height: 1754 });
  });

  it("pula o APP1 (EXIF) e lê o SOF de um JPEG", () => {
    const exif = [0xff, 0xe1, 0x00, 0x06, 1, 2, 3, 4];
    const sof = [0xff, 0xc0, 0x00, 0x11, 0x08, 0x0f, 0xc0, 0x0b, 0xd0, 0x03];
    const bytes = new Uint8Array([0xff, 0xd8, ...exif, ...sof, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(readImageSize(bytes)).toEqual({ width: 3024, height: 4032 });
  });

  it("recusa arquivos que não são imagem", () => {
    expect(readImageSize(new TextEncoder().encode("não é imagem nenhuma"))).toBeNull();
  });
});
