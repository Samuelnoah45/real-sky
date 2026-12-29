import { fileType } from './file-type';

const pad = (start: number[] | string) => Buffer.concat([Buffer.from(start as string), Buffer.alloc(16)]);

describe('fileType', () => {
  it('goes by the first bytes, not by the name', () => {
    expect(fileType(pad([0xff, 0xd8, 0xff, 0xe0]))?.ext).toBe('jpg');
    expect(fileType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext).toBe('png');
    expect(fileType(pad('RIFF1234WEBP'))?.ext).toBe('webp');
    expect(fileType(pad('%PDF-1.7'))?.ext).toBe('pdf');
  });

  it('refuses pages, scripts and anything it does not know', () => {
    expect(fileType(pad('<html><script>'))).toBeNull();
    expect(fileType(pad('<svg xmlns='))).toBeNull();
    expect(fileType(pad('PK\u0003\u0004'))).toBeNull();
    expect(fileType(Buffer.from('%PDF-'))).toBeNull();
  });
});
