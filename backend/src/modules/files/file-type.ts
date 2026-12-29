// Works out what a file is from its first bytes. The name and type a browser sends can't be trusted.
export interface FileType {
  mime: string;
  ext: string;
}

export function fileType(b: Buffer): FileType | null {
  const text = (from: number, to: number) => b.subarray(from, to).toString('latin1');
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (text(0, 5) === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}
