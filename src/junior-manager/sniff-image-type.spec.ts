import { sniffImageType } from './sniff-image-type';

describe('sniffImageType', () => {
  const pad = (head: number[]): Buffer => Buffer.concat([Buffer.from(head), Buffer.alloc(16)]);

  it('reads the type from the bytes, not from a wrong label', () => {
    expect(sniffImageType(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImageType(pad([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(sniffImageType(Buffer.concat([Buffer.from('RIFF0000WEBP'), Buffer.alloc(8)]))).toBe('image/webp');
  });

  it('gives null for anything else', () => {
    expect(sniffImageType(pad([0x25, 0x50, 0x44, 0x46]))).toBeNull();
  });
});
