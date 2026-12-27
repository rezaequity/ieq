/**
 * Pure TypeScript, zero-dependency PKWARE ZIP writer (STORE method 0 + IEEE CRC-32)
 * and XML escaping utility for generating valid OOXML (.docx & .xlsx) files in
 * Cloudflare Workers, Browser, and Node/Vitest environments.
 */

export interface ZipFileEntry {
  /** Forward-slash relative path inside the ZIP archive (e.g. "word/document.xml") */
  path: string;
  /** UTF-8 string or raw binary bytes */
  content: string | Uint8Array;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Strip illegal XML 1.0 control characters and escape XML special entities.
 */
export function escapeXml(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  const str = String(raw).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function getDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getUTCFullYear()));
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const seconds = Math.floor(date.getUTCSeconds() / 2);

  const dosTime = (hours << 11) | (minutes << 5) | seconds;
  const dosDate = ((year - 1980) << 9) | (month << 5) | day;
  return { dosTime, dosDate };
}

/**
 * Assemble a standards-compliant PKWARE ZIP archive (STORE mode) from entries.
 */
export function createZipArchive(entries: ZipFileEntry[], timestamp = new Date()): Uint8Array {
  const encoder = new TextEncoder();
  const { dosTime, dosDate } = getDosDateTime(timestamp);

  const prepared = entries.map((entry) => {
    const normalizedPath = entry.path.replace(/^\/+/, "").replace(/\\/g, "/");
    const nameBytes = encoder.encode(normalizedPath);
    const dataBytes =
      typeof entry.content === "string" ? encoder.encode(entry.content) : entry.content;
    const crc = computeCrc32(dataBytes);
    return {
      nameBytes,
      dataBytes,
      crc,
      offset: 0,
    };
  });

  // Compute exact byte sizes up front
  let localSectionBytes = 0;
  let centralSectionBytes = 0;
  for (const item of prepared) {
    item.offset = localSectionBytes;
    localSectionBytes += 30 + item.nameBytes.length + item.dataBytes.length;
    centralSectionBytes += 46 + item.nameBytes.length;
  }
  const totalBytes = localSectionBytes + centralSectionBytes + 22;

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);
  let pos = 0;

  // 1. Local File Headers + File Data
  for (const item of prepared) {
    view.setUint32(pos, 0x04034b50, true); // Local file header signature
    view.setUint16(pos + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(pos + 6, 0x0800, true); // General purpose bit flag: UTF-8 filenames
    view.setUint16(pos + 8, 0, true); // Compression method: 0 (STORE)
    view.setUint16(pos + 10, dosTime, true);
    view.setUint16(pos + 12, dosDate, true);
    view.setUint32(pos + 14, item.crc, true);
    view.setUint32(pos + 18, item.dataBytes.length, true); // Compressed size
    view.setUint32(pos + 22, item.dataBytes.length, true); // Uncompressed size
    view.setUint16(pos + 26, item.nameBytes.length, true); // File name length
    view.setUint16(pos + 28, 0, true); // Extra field length
    pos += 30;

    out.set(item.nameBytes, pos);
    pos += item.nameBytes.length;

    out.set(item.dataBytes, pos);
    pos += item.dataBytes.length;
  }

  const centralDirOffset = pos;

  // 2. Central Directory File Headers
  for (const item of prepared) {
    view.setUint32(pos, 0x02014b50, true); // Central directory signature
    view.setUint16(pos + 4, 20, true); // Version made by
    view.setUint16(pos + 6, 20, true); // Version needed to extract
    view.setUint16(pos + 8, 0x0800, true); // UTF-8 filename flag
    view.setUint16(pos + 10, 0, true); // STORE
    view.setUint16(pos + 12, dosTime, true);
    view.setUint16(pos + 14, dosDate, true);
    view.setUint32(pos + 16, item.crc, true);
    view.setUint32(pos + 20, item.dataBytes.length, true);
    view.setUint32(pos + 24, item.dataBytes.length, true);
    view.setUint16(pos + 28, item.nameBytes.length, true);
    view.setUint16(pos + 30, 0, true); // Extra length
    view.setUint16(pos + 32, 0, true); // Comment length
    view.setUint16(pos + 34, 0, true); // Disk number start
    view.setUint16(pos + 36, 0, true); // Internal file attributes
    view.setUint32(pos + 38, 0, true); // External file attributes
    view.setUint32(pos + 42, item.offset, true); // Relative offset of local header
    pos += 46;

    out.set(item.nameBytes, pos);
    pos += item.nameBytes.length;
  }

  // 3. End of Central Directory (EOCD) Record
  view.setUint32(pos, 0x06054b50, true); // EOCD signature
  view.setUint16(pos + 4, 0, true); // Number of this disk
  view.setUint16(pos + 6, 0, true); // Disk where central directory starts
  view.setUint16(pos + 8, prepared.length, true); // Entries on this disk
  view.setUint16(pos + 10, prepared.length, true); // Total entries
  view.setUint32(pos + 12, centralSectionBytes, true); // Size of central directory
  view.setUint32(pos + 16, centralDirOffset, true); // Offset of central directory
  view.setUint16(pos + 20, 0, true); // Comment length

  return out;
}
