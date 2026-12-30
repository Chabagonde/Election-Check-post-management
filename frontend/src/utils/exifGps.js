/**
 * Pure client-side JPEG EXIF GPS coordinate extractor (zero external dependencies).
 * Reads APP1 (0xFFE1) Exif TIFF IFD and converts DMS rationals to decimal degrees.
 */
const readAscii = (view, offset, length) => {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    if (offset + i >= view.byteLength) break;
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
};

const readRationalTriple = (view, offset, littleEndian) => {
  if (offset + 24 > view.byteLength) return null;
  const values = [];
  for (let i = 0; i < 3; i += 1) {
    const num = view.getUint32(offset + i * 8, littleEndian);
    const den = view.getUint32(offset + i * 8 + 4, littleEndian);
    if (!den) return null;
    values.push(num / den);
  }
  return values[0] + values[1] / 60 + values[2] / 3600;
};

const parseGpsIfd = (view, tiffStart, gpsOffset, littleEndian) => {
  const ifdStart = tiffStart + gpsOffset;
  if (ifdStart + 2 > view.byteLength) return null;
  const entryCount = view.getUint16(ifdStart, littleEndian);

  let latRef = 'N';
  let lonRef = 'E';
  let latVal = null;
  let lonVal = null;

  for (let i = 0; i < entryCount; i += 1) {
    const entryOffset = ifdStart + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);

    if (tag === 0x0001) {
      // GPSLatitudeRef ('N' or 'S')
      latRef = String.fromCharCode(view.getUint8(entryOffset + 8)).toUpperCase();
    } else if (tag === 0x0003) {
      // GPSLongitudeRef ('E' or 'W')
      lonRef = String.fromCharCode(view.getUint8(entryOffset + 8)).toUpperCase();
    } else if (tag === 0x0002 && count === 3) {
      // GPSLatitude
      const valueOffset = view.getUint32(entryOffset + 8, littleEndian);
      latVal = readRationalTriple(view, tiffStart + valueOffset, littleEndian);
    } else if (tag === 0x0004 && count === 3) {
      // GPSLongitude
      const valueOffset = view.getUint32(entryOffset + 8, littleEndian);
      lonVal = readRationalTriple(view, tiffStart + valueOffset, littleEndian);
    }
  }

  if (latVal === null || lonVal === null) return null;
  if (!Number.isFinite(latVal) || !Number.isFinite(lonVal)) return null;

  const latitude = latRef === 'S' ? -latVal : latVal;
  const longitude = lonRef === 'W' ? -lonVal : lonVal;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (latitude === 0 && longitude === 0) return null;

  return {
    latitude: Number(latitude.toFixed(6)),
    longitude: Number(longitude.toFixed(6)),
    source: 'EXIF GPS',
  };
};

export const extractExifGps = async (file) => {
  if (!file || typeof file.arrayBuffer !== 'function') return null;
  try {
    // EXIF APP1 is always near the start of a JPEG file (first 256 KB is plenty)
    const slice = file.slice(0, 262144);
    const buffer = await slice.arrayBuffer();
    const view = new DataView(buffer);

    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
      return null; // Not a JPEG
    }

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffda || marker === 0xffd9) break; // SOS / EOI
      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > view.byteLength) break;

      if (marker === 0xffe1 && segLen > 10) {
        const header = readAscii(view, offset + 2, 6);
        if (header.startsWith('Exif\0')) {
          const tiffStart = offset + 8;
          const byteOrder = readAscii(view, tiffStart, 2);
          const littleEndian = byteOrder === 'II';
          if (byteOrder !== 'II' && byteOrder !== 'MM') return null;
          if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) return null;

          const ifd0Offset = view.getUint32(tiffStart + 4, littleEndian);
          const ifd0Start = tiffStart + ifd0Offset;
          if (ifd0Start + 2 > view.byteLength) return null;

          const entries = view.getUint16(ifd0Start, littleEndian);
          for (let i = 0; i < entries; i += 1) {
            const entry = ifd0Start + 2 + i * 12;
            if (entry + 12 > view.byteLength) break;
            const tag = view.getUint16(entry, littleEndian);
            if (tag === 0x8825) {
              // GPSInfoIFDPointer
              const gpsOffset = view.getUint32(entry + 8, littleEndian);
              return parseGpsIfd(view, tiffStart, gpsOffset, littleEndian);
            }
          }
          return null;
        }
      }
      offset += segLen;
    }
    return null;
  } catch {
    return null;
  }
};
