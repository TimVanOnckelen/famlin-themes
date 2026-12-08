// Minimal image header parsing (no dependencies): format and pixel size of a
// PNG or WebP (VP8 lossy, VP8L lossless, VP8X extended) straight from the bytes.
// Returns { format: 'png'|'webp', width, height } or throws Error with a reason.

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export function readImageInfo(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIG)) return readPng(buf)
  if (buf.length >= 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return readWebp(buf)
  throw new Error('not a PNG or WebP file (bad magic bytes)')
}

function readPng(buf) {
  if (buf.length < 33 || buf.readUInt32BE(8) !== 13 || buf.toString('latin1', 12, 16) !== 'IHDR') throw new Error('PNG has no valid IHDR chunk')
  return { format: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

function readWebp(buf) {
  if (buf.length < 30) throw new Error('WebP file is truncated')
  const type = buf.toString('latin1', 12, 16)
  if (type === 'VP8 ') {
    // Lossy: 3-byte frame tag, start code 9d 01 2a, then 14-bit width and height.
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) throw new Error('WebP VP8 frame has a bad start code')
    return { format: 'webp', width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff }
  }
  if (type === 'VP8L') {
    // Lossless: signature 0x2f, then 14-bit (width-1) and 14-bit (height-1).
    if (buf[20] !== 0x2f) throw new Error('WebP VP8L frame has a bad signature')
    const bits = buf.readUInt32LE(21)
    return { format: 'webp', width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
  }
  if (type === 'VP8X') {
    // Extended: 24-bit little-endian canvas (width-1) and (height-1).
    return { format: 'webp', width: (buf[24] | (buf[25] << 8) | (buf[26] << 16)) + 1, height: (buf[27] | (buf[28] << 8) | (buf[29] << 16)) + 1 }
  }
  throw new Error(`unsupported WebP chunk "${type}"`)
}
