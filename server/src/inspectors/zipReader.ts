import zlib from 'node:zlib';

export interface ZipEntryMeta {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

/**
 * Pure TypeScript ZIP reader supporting Stored (0) and Deflate (8) entries.
 * Works across .hap, .hsp, .apk, .xapk, .ipa, .ipsw, and OTA .zip packages without native deps.
 */
export class ZipReader {
  private readonly buf: Buffer;
  public readonly entries: ZipEntryMeta[];

  constructor(buf: Buffer) {
    this.buf = buf;
    this.entries = this.parseCentralDirectory();
  }

  static isZip(buf: Buffer): boolean {
    if (buf.length < 22) return false;
    const sig = buf.readUInt32LE(0);
    return sig === LFH_SIG || sig === EOCD_SIG || sig === 0x08074b50;
  }

  private parseCentralDirectory(): ZipEntryMeta[] {
    const minOffset = Math.max(0, this.buf.length - 65557);
    let eocdOffset = -1;
    for (let i = this.buf.length - 22; i >= minOffset; i--) {
      if (this.buf.readUInt32LE(i) === EOCD_SIG) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) return [];

    const totalEntries = this.buf.readUInt16LE(eocdOffset + 10);
    const cdSize = this.buf.readUInt32LE(eocdOffset + 12);
    const cdOffset = this.buf.readUInt32LE(eocdOffset + 16);

    const out: ZipEntryMeta[] = [];
    let pos = cdOffset;
    const end = Math.min(this.buf.length, cdOffset + cdSize);

    for (let idx = 0; idx < totalEntries && pos + 46 <= end; idx++) {
      if (this.buf.readUInt32LE(pos) !== CD_SIG) break;
      const compressionMethod = this.buf.readUInt16LE(pos + 10);
      const compressedSize = this.buf.readUInt32LE(pos + 20);
      const uncompressedSize = this.buf.readUInt32LE(pos + 24);
      const nameLen = this.buf.readUInt16LE(pos + 28);
      const extraLen = this.buf.readUInt16LE(pos + 30);
      const commentLen = this.buf.readUInt16LE(pos + 32);
      const localHeaderOffset = this.buf.readUInt32LE(pos + 42);
      const name = this.buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

      out.push({
        name,
        compressionMethod,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });

      pos += 46 + nameLen + extraLen + commentLen;
    }

    return out;
  }

  find(predicate: (entry: ZipEntryMeta) => boolean): ZipEntryMeta | undefined {
    return this.entries.find(predicate);
  }

  readEntry(entry: ZipEntryMeta, maxBytes = 4 * 1024 * 1024): Buffer | null {
    const off = entry.localHeaderOffset;
    if (off + 30 > this.buf.length) return null;
    if (this.buf.readUInt32LE(off) !== LFH_SIG) return null;

    const nameLen = this.buf.readUInt16LE(off + 26);
    const extraLen = this.buf.readUInt16LE(off + 28);
    const dataStart = off + 30 + nameLen + extraLen;
    const dataEnd = Math.min(this.buf.length, dataStart + entry.compressedSize);
    if (dataStart > this.buf.length) return null;

    const slice = this.buf.subarray(dataStart, dataEnd);
    try {
      if (entry.compressionMethod === 0) {
        return slice.subarray(0, maxBytes);
      }
      if (entry.compressionMethod === 8) {
        const inflated = zlib.inflateRawSync(slice, { maxOutputLength: maxBytes });
        return inflated;
      }
    } catch {
      return null;
    }
    return null;
  }

  readText(nameOrEntry: string | ZipEntryMeta, maxBytes = 2 * 1024 * 1024): string | null {
    const entry = typeof nameOrEntry === 'string'
      ? this.entries.find((e) => e.name === nameOrEntry)
      : nameOrEntry;
    if (!entry) return null;
    const data = this.readEntry(entry, maxBytes);
    return data ? data.toString('utf8') : null;
  }
}
