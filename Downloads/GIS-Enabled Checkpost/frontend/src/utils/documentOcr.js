import Tesseract from 'tesseract.js';

const STATE_CODES =
  'AN|AP|AR|AS|BR|CG|CH|DD|DL|DN|GA|GJ|HP|HR|JH|JK|KA|KL|LA|LD|MH|ML|MN|MP|MZ|NL|OD|OR|PB|PY|RJ|SK|TN|TR|TS|UK|UP|WB';

const normalizeOcrText = (raw = '') =>
  String(raw)
    .replace(/\r/g, '\n')
    .replace(/[|]/g, 'I')
    .replace(/\t+/g, ' ')
    .trim();

const normalizeRotation = (deg = 0) => {
  const num = Number(deg) || 0;
  return ((Math.round(num / 90) * 90) % 360 + 360) % 360;
};

const loadImageElement = async (file) => {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => {
        if (typeof bitmap.close === 'function') bitmap.close();
      },
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode image for OCR preprocessing.'));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
};

/**
 * Draws the uploaded document photo onto an HTML <canvas>, applies rotation,
 * upscales small images (and caps oversized ones for performance), and converts
 * to high-contrast grayscale so Tesseract reads Indian ID text cleanly.
 */
export const preprocessImageToCanvas = async (file, rotation = 0) => {
  const deg = normalizeRotation(rotation);
  const { source, width: rawW, height: rawH, cleanup } = await loadImageElement(file);

  try {
    if (!rawW || !rawH) {
      throw new Error('Image has invalid dimensions.');
    }

    // Upscale by 2x when image width < 1200px (capped at 2400px for mobile performance)
    let scale = 1;
    if (rawW < 1200) {
      scale = Math.min(2, 2400 / Math.max(rawW, rawH));
    } else if (Math.max(rawW, rawH) > 2200) {
      scale = 2200 / Math.max(rawW, rawH);
    }

    const drawW = Math.max(1, Math.round(rawW * scale));
    const drawH = Math.max(1, Math.round(rawH * scale));
    const swapDims = deg === 90 || deg === 270;

    const canvas = document.createElement('canvas');
    canvas.width = swapDims ? drawH : drawW;
    canvas.height = swapDims ? drawW : drawH;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    // Solid white background prevents dark halos around transparent/rotated corners
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    // Convert to high-contrast grayscale using 2nd-98th percentile contrast stretching
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    const pixelCount = data.length / 4;
    const histogram = new Uint32Array(256);
    const grayValues = new Uint8Array(pixelCount);

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      grayValues[p] = lum;
      histogram[lum] += 1;
    }

    const lowTarget = Math.floor(pixelCount * 0.02);
    const highTarget = Math.floor(pixelCount * 0.98);
    let cumulative = 0;
    let minVal = 0;
    for (let i = 0; i < 256; i += 1) {
      cumulative += histogram[i];
      if (cumulative >= lowTarget) {
        minVal = i;
        break;
      }
    }

    cumulative = 0;
    let maxVal = 255;
    for (let i = 255; i >= 0; i -= 1) {
      cumulative += histogram[i];
      if (cumulative >= pixelCount - highTarget) {
        maxVal = i;
        break;
      }
    }

    const range = Math.max(24, maxVal - minVal);
    // Soft contrast boost preserves thin RC card fonts (NO harsh binary threshold)
    const contrastBoost = 1.18;

    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      let norm = ((grayValues[p] - minVal) / range) * 255;
      norm = (norm - 128) * contrastBoost + 128;
      const out = norm < 0 ? 0 : norm > 255 ? 255 : Math.round(norm);
      data[i] = out;
      data[i + 1] = out;
      data[i + 2] = out;
      data[i + 3] = 255;
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
  } finally {
    cleanup();
  }
};

const toIsoDate = (day, month, year) => {
  const d = Number.parseInt(day, 10);
  const m = Number.parseInt(month, 10);
  const y = Number.parseInt(year, 10);
  if (!Number.isFinite(d) || !Number.isFinite(m) || !Number.isFinite(y)) return '';
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return '';
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

const fixLetterSlot = (str = '') =>
  str
    .toUpperCase()
    .replace(/0/g, 'O')
    .replace(/1/g, 'I')
    .replace(/5/g, 'S')
    .replace(/8/g, 'B');

const fixDigitSlot = (str = '') =>
  str
    .toUpperCase()
    .replace(/[OQD]/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/B/g, '8')
    .replace(/S/g, '5')
    .replace(/Z/g, '2');

const STATE_CODE_SET = new Set(STATE_CODES.split('|'));

const cleanRcText = (raw = '') =>
  String(raw)
    .toUpperCase()
    .replace(/\r?\n+/g, ' ')
    .replace(/[:;,|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeAndValidateRcMatch = (rawState, rawDist, rawSeries, rawNum) => {
  const st = fixLetterSlot(rawState);
  const dist = fixDigitSlot(rawDist);
  const series = fixLetterSlot(rawSeries);
  const num = fixDigitSlot(rawNum);
  if (!STATE_CODE_SET.has(st)) return '';
  if (!/^\d{1,2}$/.test(dist)) return '';
  if (!/^[A-Z]{1,3}$/.test(series)) return '';
  if (!/^\d{4}$/.test(num) || num === '0000') return '';
  return `${st} ${dist.padStart(2, '0')} ${series} ${num}`;
};

const RELAXED_RC_RE =
  /\b([A-Z]{2})\s*[-.]?\s*([0-9OIL]{1,2})\s*[-.]?\s*([A-Z0-9]{1,3})\s*[-.]?\s*([0-9OILBZS]{4})\b/g;

const extractFromSnippet = (snippet = '', allowRawFallback = false) => {
  const clean = cleanRcText(snippet);
  let m;

  // 1. Relaxed pattern matching user-specified OCR character classes
  RELAXED_RC_RE.lastIndex = 0;
  while ((m = RELAXED_RC_RE.exec(clean)) !== null) {
    const after = clean.slice(m.index + m[0].length, m.index + m[0].length + 4);
    // Avoid matching the prefix of a 15-character Driving Licence number (e.g. KA14 20180012345)
    if (/^\d{2,4}/.test(after.trim())) continue;
    const formatted = normalizeAndValidateRcMatch(m[1], m[2], m[3], m[4]);
    if (formatted) return formatted;
    if (allowRawFallback && STATE_CODE_SET.has(fixLetterSlot(m[1]))) {
      return m[0].replace(/\s+/g, ' ').trim();
    }
  }

  // 2. Flexible fallback allowing OCR digits in state code (0->O, 1->I, 8->B, 5->S)
  const flexRe = /([A-Z0158]{2})\s*[-.]?\s*([0-9OILQDBSZ]{1,2})\s*[-.]?\s*([A-Z0-9]{1,3})\s*[-.]?\s*([0-9OILQDBSZ]{4})/g;
  while ((m = flexRe.exec(clean)) !== null) {
    const after = clean.slice(m.index + m[0].length, m.index + m[0].length + 4);
    if (/^\d{2,4}/.test(after.trim())) continue;
    const rawDigits = (m[2] + m[4]).replace(/[^0-9]/g, '').length;
    if (rawDigits < 3) continue;
    const formatted = normalizeAndValidateRcMatch(m[1], m[2], m[3], m[4]);
    if (formatted) return formatted;
    if (allowRawFallback && STATE_CODE_SET.has(fixLetterSlot(m[1]))) {
      return m[0].replace(/\s+/g, ' ').trim();
    }
  }

  // 3. Compact spaceless token (e.g. KA14AB1234, KAI4AB12O4)
  const compactRe = /\b([A-Z0-9]{8,11})\b/g;
  while ((m = compactRe.exec(clean)) !== null) {
    const tok = m[1];
    const rawDigits = (tok.slice(2, 4) + tok.slice(-4)).replace(/[^0-9]/g, '').length;
    if (rawDigits < 4) continue;
    const formatted = normalizeAndValidateRcMatch(
      tok.slice(0, 2),
      tok.slice(2, 4),
      tok.slice(4, -4),
      tok.slice(-4)
    );
    if (formatted) return formatted;
  }

  return '';
};

const RC_LABEL_RE =
  /(?:REGN(?:\.?\s*NO\.?)?|REG\.?\s*NO\.?|REGISTRATION(?:\s*NO\.?)?|RC\.?\s*NO\.?|VH\.?\s*NO\.?|VEHICLE\.?\s*NO\.?)\s*([A-Z0-9\s.\-]{6,26})/gi;

export const extractVehicleRegNumber = (text = '') => {
  // Clean raw text: uppercase, newlines -> spaces, strip stray punctuation (: ; , |)
  const cleaned = cleanRcText(text);

  // Pass 1: Search right after RC labels (REGN, REG NO, REGISTRATION, RC NO, VH NO)
  let lm;
  RC_LABEL_RE.lastIndex = 0;
  while ((lm = RC_LABEL_RE.exec(cleaned)) !== null) {
    const found = extractFromSnippet(lm[1], true);
    if (found) {
      RC_LABEL_RE.lastIndex = 0;
      return found;
    }
  }
  RC_LABEL_RE.lastIndex = 0;

  // Pass 2: Scan entire cleaned text for any Indian registration pattern
  return extractFromSnippet(cleaned, false);
};

export const extractRcNumber = extractVehicleRegNumber;

export const extractDrivingLicenceNumber = (text = '') => {
  const clean = text.toUpperCase();

  // Exact Indian DL pattern: [A-Z]{2}\s?\d{2}\s?\d{4}\s?\d{7} or [A-Z]{2}\d{13}
  const strictRe = new RegExp(
    `\\b(${STATE_CODES})[\\s-]?(\\d{2})[\\s-]?((?:19|20)\\d{2})[\\s-]?(\\d{7})\\b`
  );
  const strictMatch = clean.match(strictRe);
  if (strictMatch) {
    return `${strictMatch[1]}${strictMatch[2]} ${strictMatch[3]}${strictMatch[4]}`;
  }

  // General 2-letter state prefix DL pattern (handles OCR misreading state code slightly)
  const generalRe = /\b([A-Z]{2})[\s-]?(\d{2})[\s-]?(\d{4})[\s-]?(\d{7})\b/;
  const generalMatch = clean.match(generalRe);
  if (generalMatch) {
    return `${generalMatch[1]}${generalMatch[2]} ${generalMatch[3]}${generalMatch[4]}`;
  }

  // Slightly looser serial length (5-8 digits) for degraded cards
  const looseRe = new RegExp(
    `\\b(${STATE_CODES})[\\s-]?(\\d{2})[\\s-]?((?:19|20)\\d{2})[\\s-]?(\\d{5,8})\\b`
  );
  const looseMatch = clean.match(looseRe);
  if (looseMatch) {
    return `${looseMatch[1]}${looseMatch[2]} ${looseMatch[3]}${looseMatch[4]}`;
  }

  // Fallback with explicit DL/Licence label
  const labelled = clean.match(/(?:DL|LICENCE|LICENSE)\s*(?:NO|NUMBER|#|:)?\s*([A-Z]{2}[\s-]?[0-9\s-]{10,18})/);
  if (labelled) {
    return labelled[1].replace(/\s+/g, ' ').trim();
  }
  return '';
};

const cleanExtractedName = (rawName = '') => {
  return rawName
    .replace(/^[\s:.\-/]+/, '')
    .replace(/\b(S\/O|D\/O|W\/O|S\/D\/W|SON OF|DAUGHTER OF|WIFE OF)\b.*$/i, '')
    .replace(/[^a-zA-Z.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const INVALID_NAME_WORDS =
  /^(OF|THE|FATHER|ADDRESS|VALID|DATE|ISSUE|DOB|BIRTH|KARNATAKA|INDIA|UNION|GOVERNMENT|GOVT|TRANSPORT|DEPARTMENT|LICENCE|LICENSE|CERTIFICATE|VEHICLE|MOTOR|DRIVING|REGISTRATION|CARD)$/i;

export const extractHolderName = (text = '') => {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const directMatch = line.match(
      /(?:HOLDER\s+NAME|OWNER\s+NAME|REGD\.?\s*OWNER|NAME)\s*[:.\-]?\s*([A-Za-z][A-Za-z.\s]{2,48})/i
    );
    if (directMatch) {
      const candidate = cleanExtractedName(directMatch[1]);
      const firstWord = candidate.split(' ')[0] || '';
      if (candidate.length >= 3 && !INVALID_NAME_WORDS.test(firstWord)) {
        return candidate;
      }
      if (lines[i + 1]) {
        const nextCand = cleanExtractedName(lines[i + 1]);
        const nextFirst = nextCand.split(' ')[0] || '';
        if (nextCand.length >= 3 && !INVALID_NAME_WORDS.test(nextFirst)) {
          return nextCand;
        }
      }
    }

    if (/\b(S\/D\/W|S\/O|D\/O|W\/O|SON\s+OF|WIFE\s+OF)\b/i.test(line) && i > 0) {
      const prevCand = cleanExtractedName(lines[i - 1]);
      if (
        prevCand.length >= 3 &&
        !/GOVERNMENT|INDIA|KARNATAKA|UNION|LICENCE|CERTIFICATE|TRANSPORT/i.test(prevCand)
      ) {
        return prevCand;
      }
    }
  }
  return '';
};

const ISSUE_OR_DOB_RE =
  /(DATE\s+OF\s+FIRST\s+ISSUE|FIRST\s+ISSUE|ISSUE\s*DATE|\bDATE\s+OF\s+ISSUE\b|\bDOI\b|\bREGN\.?\s*DATE\b|\bDATE\s+OF\s+REG|\bDOB\b|DATE\s+OF\s+BIRTH)/i;

const VALIDITY_KEYWORD_RE =
  /(VALID\s*TILL|VALIDITY|VALID\s*UPTO|REGN\.?\s*UPTO|FIT\.?\s*UPTO|EXPIRY|\bEXP\b|\bUP\s*TO\b|\bNT\b)/i;

const collectDatesFromString = (str = '') => {
  const dateRe = /\b(\d{1,2})[-/.](\d{1,2})[-/.]((?:19|20)\d{2})\b/g;
  const dates = [];
  let m;
  while ((m = dateRe.exec(str)) !== null) {
    const iso = toIsoDate(m[1], m[2], m[3]);
    if (iso) dates.push(iso);
  }
  return dates;
};

/**
 * Extracts validity/expiry date in YYYY-MM-DD format.
 * Prefers dates near "Valid Till", "Validity", or "NT" and explicitly ignores
 * "Date of First Issue", "Issue Date", "DOI", and "DOB" dates.
 */
export const extractValidityDate = (text = '') => {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // Pass 1: strict match near "Valid Till" / "Validity" / "NT" / "Regn Upto" / "Expiry"
  const preferredDates = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const match = line.match(VALIDITY_KEYWORD_RE);
    if (!match) continue;

    // Slice starting from the validity keyword so earlier "Date of First Issue" on same line is ignored
    const fromKeyword = line.slice(match.index);
    // Stop before any trailing "Date of First Issue" / "DOI" label on the same line
    const cutoffMatch = fromKeyword.match(ISSUE_OR_DOB_RE);
    const cleanSegment = cutoffMatch ? fromKeyword.slice(0, cutoffMatch.index) : fromKeyword;

    let dates = collectDatesFromString(cleanSegment);
    if (dates.length === 0 && lines[i + 1] && !ISSUE_OR_DOB_RE.test(lines[i + 1])) {
      dates = collectDatesFromString(lines[i + 1]);
    }
    if (dates.length > 0) {
      preferredDates.push(...dates);
    }
  }

  if (preferredDates.length > 0) {
    return preferredDates.sort().pop();
  }

  // Pass 2: fallback to dates on lines that are NOT "Date of First Issue" / "DOI" / "DOB" / "Issue Date"
  const nonIssueDates = [];
  for (const line of lines) {
    if (ISSUE_OR_DOB_RE.test(line)) continue;
    nonIssueDates.push(...collectDatesFromString(line));
  }

  if (nonIssueDates.length > 0) {
    return nonIssueDates.sort().pop();
  }

  return '';
};

/**
 * Parses raw OCR text into structured Indian document fields safely without throwing.
 */
export const parseIndianDocumentText = (rawText = '', category = 'DRIVING_LICENCE') => {
  const normalized = normalizeOcrText(rawText);
  const vehicleReg = extractVehicleRegNumber(normalized);
  const dlNumber = extractDrivingLicenceNumber(normalized);
  const holderName = extractHolderName(normalized);
  const expiryDate = extractValidityDate(normalized);

  let documentNumberRef = '';
  if (category === 'DRIVING_LICENCE') {
    documentNumberRef = dlNumber || '';
  } else if (category === 'VEHICLE_RC') {
    documentNumberRef = vehicleReg || '';
  } else if (category === 'VEHICLE_INSURANCE' || category === 'PERMIT') {
    const pol = normalized.match(/(?:POLICY|PERMIT|CERT)\s*(?:NO|NUMBER|#|:)?\s*([A-Z0-9/-]{5,24})/i);
    documentNumberRef = pol ? pol[1].trim() : vehicleReg || '';
  }

  const matchedCount = [documentNumberRef, holderName, expiryDate].filter(Boolean).length;

  return {
    rawText: normalized,
    matchedCount,
    fields: {
      documentNumberRef,
      holderInfo: holderName,
      expiryDate,
      vehicleRegistration: vehicleReg,
      driverName: category === 'DRIVING_LICENCE' ? holderName : '',
    },
  };
};

const normalizePlateKey = (plate = '') =>
  String(plate).toUpperCase().replace(/[^A-Z0-9]/g, '');

const formatIsoToDDMMYYYY = (iso = '') => {
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
};

const DOC_KEYWORD_RULES = [
  {
    type: 'DRIVING_LICENCE',
    label: 'Driving Licence',
    regex: /\b(DRIVING\s+LICEN[CS]E|DL\s*NO|\bDL\b|LICEN[CS]E|MCWG|MCWOG|LMV|TRANS|NON[\s-]?TRANS)\b/i,
  },
  {
    type: 'VEHICLE_RC',
    label: 'RC',
    regex: /\b(FORM\s*23|REGISTRATION|REGN\.?\s*NO|REG\.?\s*NO|CHASSIS|ENGINE\s*NO|OWNER\s*NAME|REGISTERING\s+AUTHORITY|MOTOR\s+VEHICLE)\b/i,
  },
  {
    type: 'VEHICLE_INSURANCE',
    label: 'Insurance',
    regex: /\b(INSURANCE|POLICY\s*NO|INSURER|THIRD[\s-]?PARTY|COMPREHENSIVE|VALID\s*UPTO|PERIOD\s+OF\s+INSURANCE)\b/i,
  },
  {
    type: 'PERMIT',
    label: 'Permit',
    regex: /\b(PERMIT|NATIONAL\s+PERMIT|AUTHORIZATION|GOODS\s+PERMIT|ROUTE|VALID\s*UPTO)\b/i,
  },
];

/**
 * Automatically determines Verification Status from OCR text, extracted fields,
 * Tesseract confidence, expiry date vs today, and active vehicle RC plate cross-check.
 * Returns a backend-compatible enum status (`VERIFIED` | `EXPIRED` | `INCONSISTENT` | `PENDING`).
 */
export const evaluateDocumentVerification = ({
  rawText = '',
  category = 'DRIVING_LICENCE',
  fields = {},
  confidence = null,
  expectedVehicleReg = '',
  todayIso = '',
} = {}) => {
  const upper = String(rawText || '').toUpperCase();
  const docNum = String(fields?.documentNumberRef || fields?.vehicleRegistration || '').trim();
  const holder = String(fields?.holderInfo || fields?.driverName || '').trim();
  const expiryIso = String(fields?.expiryDate || '').trim();

  // Detect document type from OCR keywords
  const matchedRule = DOC_KEYWORD_RULES.find((r) => r.regex.test(upper)) || null;
  const detectedType = matchedRule?.type || '';
  const detectedTypeLabel =
    matchedRule?.label ||
    (category === 'DRIVING_LICENCE'
      ? 'DL'
      : category === 'VEHICLE_RC'
      ? 'RC'
      : category === 'VEHICLE_INSURANCE'
      ? 'Insurance'
      : 'Permit');

  const today = todayIso || new Date().toISOString().slice(0, 10);

  // 1. Cross-check extracted RC plate against active vehicle plate (when both exist)
  if (category === 'VEHICLE_RC' && expectedVehicleReg && docNum) {
    const extKey = normalizePlateKey(docNum);
    const expKey = normalizePlateKey(expectedVehicleReg);
    if (extKey && expKey && extKey !== expKey) {
      return {
        backendStatus: 'INCONSISTENT',
        displayLabel: 'Mismatch / Flagged',
        reason: `Extracted RC (${docNum}) does not match active vehicle (${expectedVehicleReg})`,
        detectedType: detectedType || category,
        detectedTypeLabel,
        isMismatch: true,
      };
    }
  }

  // 2. Check expiry date against today's date
  if (expiryIso && /^\d{4}-\d{2}-\d{2}$/.test(expiryIso) && expiryIso < today) {
    return {
      backendStatus: 'EXPIRED',
      displayLabel: 'Expired',
      reason: `Expiry date passed on ${formatIsoToDDMMYYYY(expiryIso)}`,
      detectedType: detectedType || category,
      detectedTypeLabel,
      isMismatch: false,
    };
  }

  // 3. Check OCR clarity / required fields
  const lowConfidence = typeof confidence === 'number' && confidence > 0 && confidence < 45;
  if (!docNum) {
    return {
      backendStatus: 'INCONSISTENT',
      displayLabel: 'Flagged / Needs Review',
      reason: lowConfidence
        ? 'Photo too blurry / low OCR clarity — document number not found'
        : `Required ${detectedTypeLabel} number could not be read clearly`,
      detectedType,
      detectedTypeLabel,
      isMismatch: false,
    };
  }

  if (lowConfidence) {
    return {
      backendStatus: 'INCONSISTENT',
      displayLabel: 'Flagged / Needs Review',
      reason: `Low scan clarity (${Math.round(confidence)}%) — please review photo`,
      detectedType,
      detectedTypeLabel,
      isMismatch: false,
    };
  }

  const hasKeywordOrName = Boolean(matchedRule || holder);
  if (!hasKeywordOrName) {
    return {
      backendStatus: 'INCONSISTENT',
      displayLabel: 'Flagged / Needs Review',
      reason: `Key ${detectedTypeLabel} keywords or holder name could not be confirmed`,
      detectedType,
      detectedTypeLabel,
      isMismatch: false,
    };
  }

  // 4. Valid document number + keyword/name, and expiry (if detected) is in the future
  const expiryClause = expiryIso
    ? ` & future expiry (${formatIsoToDDMMYYYY(expiryIso)}) detected`
    : ' & key document details detected';
  const matchClause =
    category === 'VEHICLE_RC' && expectedVehicleReg ? ' (matches active vehicle)' : '';

  return {
    backendStatus: 'VERIFIED',
    displayLabel: 'Auto-Verified',
    reason: `Valid ${detectedTypeLabel} number${matchClause}${expiryClause}`,
    detectedType: detectedType || category,
    detectedTypeLabel,
    isMismatch: false,
  };
};

/**
 * Runs local client-side Tesseract.js OCR on a preprocessed HTML canvas
 * (rotated, upscaled if small, high-contrast grayscale).
 * Requires no external paid API key.
 */
export const runDocumentOcr = async (file, category, optionsOrCallback = {}) => {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('OCR scanning supports image files (JPG, PNG, WebP).');
  }

  const options =
    typeof optionsOrCallback === 'function'
      ? { rotation: 0, onProgress: optionsOrCallback }
      : optionsOrCallback || {};

  const rotation = normalizeRotation(options.rotation || 0);
  const expectedVehicleReg = options.expectedVehicleReg || '';
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;

  if (onProgress) {
    onProgress({ status: 'preprocessing', progress: 8 });
  }

  const canvas = await preprocessImageToCanvas(file, rotation);

  if (onProgress) {
    onProgress({ status: 'loading engine', progress: 15 });
  }

  const result = await Tesseract.recognize(canvas, 'eng', {
    logger: (msg) => {
      if (onProgress && msg.status) {
        const rawPct = typeof msg.progress === 'number' ? msg.progress : 0;
        const scaledPct =
          msg.status === 'recognizing text'
            ? Math.min(99, Math.round(25 + rawPct * 74))
            : Math.min(24, Math.round(15 + rawPct * 9));
        onProgress({ status: msg.status, progress: scaledPct });
      }
    },
  });

  const text = result?.data?.text || '';
  const confidence =
    typeof result?.data?.confidence === 'number' ? result.data.confidence : null;
  const parsed = parseIndianDocumentText(text, category);
  const verification = evaluateDocumentVerification({
    rawText: parsed.rawText,
    category,
    fields: parsed.fields,
    confidence,
    expectedVehicleReg,
  });

  return {
    ...parsed,
    confidence,
    verification,
    rotation,
  };
};

// Ordered from most specific (multi-word / model) to broader brand/category
const INDIAN_VEHICLE_CATALOG = [
  // Ten-Wheelers / Multi-Axle
  { label: '10-Wheeler Truck', pattern: /\b(10[\s-]?WHEELER|TEN[\s-]?WHEELER|MULTI[\s-]?AXLE)\b/i, vehicleType: 'TEN_WHEELER' },
  // Eight-Wheelers
  { label: '8-Wheeler Truck', pattern: /\b(8[\s-]?WHEELER|EIGHT[\s-]?WHEELER)\b/i, vehicleType: 'EIGHT_WHEELER' },

  // Six-Wheelers / Commercial / Goods Vehicles
  { label: 'Tata Ace', pattern: /\bTATA[\s-]+ACE\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Ashok Leyland', pattern: /\bASHOKA?[\s-]+LEYLAND\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Ashok Leyland Dost', pattern: /\b(BADA[\s-]+)?DOST\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Leyland', pattern: /\bLEYLAND\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Eicher Canter', pattern: /\bEICHER[\s-]+CANTER\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Eicher', pattern: /\bEICHER\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'BharatBenz', pattern: /\bBHARAT[\s-]?BENZ\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Swaraj Mazda', pattern: /\bSWARAJ[\s-]+MAZDA\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Canter', pattern: /\bCANTER\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Force Traveller', pattern: /\bFORCE[\s-]+TRAVELLER\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Traveller', pattern: /\bTRAVELLER\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Tata 407', pattern: /\bTATA[\s-]+407\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Tipper', pattern: /\bTIPPER\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Lorry', pattern: /\bLORRY\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Truck', pattern: /\bTRUCK\b/i, vehicleType: 'SIX_WHEELER' },
  { label: 'Goods Carrier', pattern: /\b(GOODS[\s-]+CARRIER|HGV|MGV|LGV)\b/i, vehicleType: 'SIX_WHEELER' },

  // Two-Wheelers
  { label: 'Honda Activa', pattern: /\bHONDA[\s-]+ACTIVA\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Activa', pattern: /\bACTIVA\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Honda Dio', pattern: /\bHONDA[\s-]+DIO\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Dio', pattern: /\bDIO\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Bajaj Pulsar', pattern: /\bBAJAJ[\s-]+PULSAR\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Pulsar', pattern: /\bPULSAR\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Hero Splendor', pattern: /\bHERO[\s-]+SPLENDOR\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Splendor', pattern: /\bSPLENDOR\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'HF Deluxe', pattern: /\bHF[\s-]+DELUXE\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Passion', pattern: /\bPASSION\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Honda Shine', pattern: /\bHONDA[\s-]+SHINE\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Shine', pattern: /\bSHINE\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Unicorn', pattern: /\bUNICORN\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Suzuki Access', pattern: /\bACCESS[\s-]?125\b|\bSUZUKI[\s-]+ACCESS\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'TVS Jupiter', pattern: /\bJUPITER\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'TVS Ntorq', pattern: /\bNTORQ\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'TVS Apache', pattern: /\bAPACHE\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Royal Enfield Classic', pattern: /\b(ROYAL[\s-]+ENFIELD|CLASSIC[\s-]+350|BULLET|HIMALAYAN|METEOR)\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Yamaha FZ', pattern: /\b(YAMAHA[\s-]+FZ|R15|MT[\s-]?15)\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Platina', pattern: /\bPLATINA\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Avenger', pattern: /\bAVENGER\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Scooty', pattern: /\b(SCOOTY|SCOOTER|MOPED|MOTORCYCLE|MCWG|MCWOG|2WN)\b/i, vehicleType: 'TWO_WHEELER' },
  { label: 'Bike', pattern: /\bBIKE\b/i, vehicleType: 'TWO_WHEELER' },

  // Four-Wheelers (Cars / SUVs / Vans)
  { label: 'Maruti Swift', pattern: /\bMARUTI[\s-]+(?:SUZUKI[\s-]+)?SWIFT\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Swift Dzire', pattern: /\bSWIFT[\s-]+DZIRE\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Swift', pattern: /\bSWIFT\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Dzire', pattern: /\bDZIRE\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Maruti Ertiga', pattern: /\bMARUTI[\s-]+(?:SUZUKI[\s-]+)?ERTIGA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Ertiga', pattern: /\bERTIGA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Baleno', pattern: /\bBALENO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Wagon R', pattern: /\bWAGON[\s-]?R\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Alto', pattern: /\bALTO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Brezza', pattern: /\bBREZZA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Eeco', pattern: /\bEECO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Omni', pattern: /\bOMNI\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Maruti Suzuki', pattern: /\bMARUTI[\s-]+SUZUKI\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Maruti', pattern: /\bMARUTI\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Toyota Innova', pattern: /\bTOYOTA[\s-]+INNOVA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Innova', pattern: /\bINNOVA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Fortuner', pattern: /\bFORTUNER\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Etios', pattern: /\bETIOS\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Mahindra Bolero', pattern: /\bMAHINDRA[\s-]+BOLERO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Bolero', pattern: /\bBOLERO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Mahindra Scorpio', pattern: /\bMAHINDRA[\s-]+SCORPIO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Scorpio', pattern: /\bSCORPIO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Thar', pattern: /\bTHAR\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'XUV', pattern: /\bXUV[\s-]?\d{3}\b|\bXUV\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Hyundai Creta', pattern: /\bHYUNDAI[\s-]+CRETA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Creta', pattern: /\bCRETA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Venue', pattern: /\bVENUE\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Verna', pattern: /\bVERNA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Hyundai i20', pattern: /\b(HYUNDAI[\s-]+)?I20\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Hyundai i10', pattern: /\b(HYUNDAI[\s-]+)?I10\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Kia Seltos', pattern: /\bKIA[\s-]+SELTOS\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Seltos', pattern: /\bSELTOS\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Sonet', pattern: /\bSONET\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Tata Nexon', pattern: /\bTATA[\s-]+NEXON\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Nexon', pattern: /\bNEXON\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Harrier', pattern: /\bHARRIER\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Safari', pattern: /\bSAFARI\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Tiago', pattern: /\bTIAGO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Altroz', pattern: /\bALTROZ\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Indica', pattern: /\bINDICA\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Sumo', pattern: /\bSUMO\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Honda City', pattern: /\bHONDA[\s-]+CITY\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Amaze', pattern: /\bAMAZE\b/i, vehicleType: 'FOUR_WHEELER' },
  { label: 'Motor Car', pattern: /\b(MOTOR[\s-]+CAR|LMV[\s-]?NT|\bLMV\b|\bCAR\b|\bSUV\b|\bJEEP\b|HATCHBACK|SEDAN)\b/i, vehicleType: 'FOUR_WHEELER' },
];

const cleanVehicleLabelText = (raw = '') =>
  raw
    .replace(/^[\s:.\-/]+/, '')
    .replace(/\b(INDIA|PVT|LTD|LIMITED|PRIVATE|MOTORS|AUTOMOBILES|CO|CLASS|FUEL|COLOR|COLOUR)\b.*$/i, '')
    .replace(/[^A-Za-z0-9\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const extractVehicleMakeModelAndType = (text = '') => {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Direct catalog match against common Indian makes/models
  let catalogMatch = null;
  for (const entry of INDIAN_VEHICLE_CATALOG) {
    if (entry.pattern.test(text)) {
      catalogMatch = entry;
      break;
    }
  }

  // 2. RC label extraction: "Maker's Name", "Maker", "Model"
  let rcMaker = '';
  let rcModel = '';
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!rcMaker) {
      const makerMatch = line.match(/(?:MAKER(?:'?S)?\s*(?:NAME|CLASS)?|MAKE)\s*[:.\-]?\s*([A-Za-z0-9][A-Za-z0-9\s.-]{2,42})/i);
      if (makerMatch) {
        const cleaned = cleanVehicleLabelText(makerMatch[1]);
        if (cleaned.length >= 3 && !/^(NAME|MODEL|CLASS|OF)$/i.test(cleaned)) {
          rcMaker = cleaned;
        }
      }
    }
    if (!rcModel) {
      const modelMatch = line.match(/(?:MODEL\s*(?:NAME)?|M\/M)\s*[:.\-]?\s*([A-Za-z0-9][A-Za-z0-9\s.-]{1,42})/i);
      if (modelMatch) {
        const cleaned = cleanVehicleLabelText(modelMatch[1]);
        if (cleaned.length >= 2 && !/^(NAME|CLASS|OF|NO)$/i.test(cleaned)) {
          rcModel = cleaned;
        }
      }
    }
  }

  let makeModel = '';
  if (rcMaker && rcModel && !rcModel.toUpperCase().includes(rcMaker.toUpperCase())) {
    makeModel = `${rcMaker} ${rcModel}`.trim();
  } else if (rcModel) {
    makeModel = rcModel;
  } else if (rcMaker) {
    makeModel = rcMaker;
  } else if (catalogMatch) {
    makeModel = catalogMatch.label;
  }

  let vehicleType = catalogMatch?.vehicleType || '';
  if (!vehicleType && makeModel) {
    const recheck = INDIAN_VEHICLE_CATALOG.find((entry) => entry.pattern.test(makeModel));
    if (recheck) vehicleType = recheck.vehicleType;
  }

  return { makeModel, vehicleType };
};

/**
 * Parses raw OCR text from a vehicle or RC photo into Module 2 vehicle details.
 */
export const parseVehiclePhotoText = (rawText = '') => {
  const normalized = normalizeOcrText(rawText);
  const registrationNumber = extractVehicleRegNumber(normalized);
  const { makeModel, vehicleType } = extractVehicleMakeModelAndType(normalized);

  const matchedCount = [registrationNumber, makeModel, vehicleType].filter(Boolean).length;

  return {
    rawText: normalized,
    matchedCount,
    fields: {
      registrationNumber,
      makeModel,
      vehicleType,
    },
  };
};

const toHexByte = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');

const rgbToHex = (r, g, b) => `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`.toUpperCase();

const rgbToHsl = (r, g, b) => {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case rn:
        h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / delta + 2) * 60;
        break;
      default:
        h = ((rn - gn) / delta + 4) * 60;
        break;
    }
  }
  return { h, s, l, chroma: max - min };
};

const describeColorShade = (name, l) => {
  if (name === 'White') return 'Pearl / Light';
  if (name === 'Silver') return 'Metallic Light';
  if (name === 'Black') return 'Dark / Solid';
  if (name === 'Grey') return l >= 0.42 ? 'Medium' : 'Dark Slate';
  if (name === 'Maroon') return 'Deep';
  if (l < 0.34) return 'Dark';
  if (l > 0.65) return 'Light';
  return 'Standard';
};

/**
 * Maps an RGB color value to the closest standard Indian vehicle color name.
 */
export const classifyRgbToVehicleColor = (r, g, b) => {
  const { h, s, l, chroma } = rgbToHsl(r, g, b);

  // Neutral / metallic paints (also prevents faint sky reflection turning silver cars blue)
  if (s < 0.16 || chroma < 0.085 || (l > 0.74 && s < 0.24)) {
    if (l >= 0.8) return { name: 'White', shade: describeColorShade('White', l) };
    if (l >= 0.56) return { name: 'Silver', shade: describeColorShade('Silver', l) };
    if (l >= 0.24) return { name: 'Grey', shade: describeColorShade('Grey', l) };
    return { name: 'Black', shade: describeColorShade('Black', l) };
  }

  let name = 'Grey';
  if (h >= 345 || h < 15) {
    name = l < 0.34 ? 'Maroon' : 'Red';
  } else if (h >= 15 && h < 42) {
    name = l < 0.38 || (s < 0.55 && l < 0.56) ? 'Brown' : 'Orange';
  } else if (h >= 42 && h < 68) {
    name = l < 0.36 ? 'Brown' : 'Yellow';
  } else if (h >= 68 && h < 168) {
    name = 'Green';
  } else if (h >= 168 && h < 262) {
    name = 'Blue';
  } else {
    name = l < 0.38 ? 'Maroon' : 'Red';
  }

  return { name, shade: describeColorShade(name, l) };
};

/**
 * Detects dominant vehicle paint color directly from an HTML <canvas> sample of
 * the center region (ignoring pure glare, deep shadows, and extreme outer edges).
 */
export const detectDominantVehicleColor = async (file, rotation = 0) => {
  const deg = normalizeRotation(rotation);
  const { source, width: rawW, height: rawH, cleanup } = await loadImageElement(file);

  try {
    if (!rawW || !rawH) return null;

    const maxSampleDim = 320;
    const scale = Math.min(1, maxSampleDim / Math.max(rawW, rawH));
    const drawW = Math.max(1, Math.round(rawW * scale));
    const drawH = Math.max(1, Math.round(rawH * scale));
    const swapDims = deg === 90 || deg === 270;

    const canvas = document.createElement('canvas');
    canvas.width = swapDims ? drawH : drawW;
    canvas.height = swapDims ? drawW : drawH;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    const startX = Math.floor(canvas.width * 0.18);
    const endX = Math.ceil(canvas.width * 0.82);
    const startY = Math.floor(canvas.height * 0.24);
    const endY = Math.ceil(canvas.height * 0.78);
    const innerStartX = Math.floor(canvas.width * 0.32);
    const innerEndX = Math.ceil(canvas.width * 0.68);
    const innerStartY = Math.floor(canvas.height * 0.34);
    const innerEndY = Math.ceil(canvas.height * 0.68);

    const w = Math.max(1, endX - startX);
    const h = Math.max(1, endY - startY);
    const { data } = ctx.getImageData(startX, startY, w, h);

    const runPass = (ignoreExtremes) => {
      const buckets = new Map();
      let totalWeight = 0;

      for (let py = 0; py < h; py += 2) {
        const absY = startY + py;
        for (let px = 0; px < w; px += 2) {
          const absX = startX + px;
          const idx = (py * w + px) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const l = (Math.max(r, g, b) + Math.min(r, g, b)) / 510;

          if (ignoreExtremes && (l < 0.08 || l > 0.96)) {
            continue;
          }

          const inInner =
            absX >= innerStartX &&
            absX <= innerEndX &&
            absY >= innerStartY &&
            absY <= innerEndY;
          const weight = inInner ? 2 : 1;

          const { name } = classifyRgbToVehicleColor(r, g, b);
          const cur = buckets.get(name) || { weight: 0, rSum: 0, gSum: 0, bSum: 0 };
          cur.weight += weight;
          cur.rSum += r * weight;
          cur.gSum += g * weight;
          cur.bSum += b * weight;
          buckets.set(name, cur);
          totalWeight += weight;
        }
      }
      return { buckets, totalWeight };
    };

    let { buckets, totalWeight } = runPass(true);
    const expectedGrid = Math.ceil(w / 2) * Math.ceil(h / 2);
    if (totalWeight < expectedGrid * 0.12) {
      ({ buckets, totalWeight } = runPass(false));
    }

    if (buckets.size === 0 || totalWeight === 0) return null;

    let winnerName = 'Grey';
    let winnerData = null;
    for (const [name, info] of buckets.entries()) {
      if (!winnerData || info.weight > winnerData.weight) {
        winnerName = name;
        winnerData = info;
      }
    }

    const avgR = winnerData.rSum / winnerData.weight;
    const avgG = winnerData.gSum / winnerData.weight;
    const avgB = winnerData.bSum / winnerData.weight;
    const { l } = rgbToHsl(avgR, avgG, avgB);

    return {
      name: winnerName,
      shade: describeColorShade(winnerName, l),
      swatchHex: rgbToHex(avgR, avgG, avgB),
      confidence: Math.round((winnerData.weight / totalWeight) * 100),
    };
  } finally {
    cleanup();
  }
};

/**
 * Default lower-center auto-crop box for vehicle number plates (50% width × 25% height, ~55%-80% from top).
 */
export const AUTO_PLATE_CROP = Object.freeze({
  x: 0.25,
  y: 0.55,
  width: 0.5,
  height: 0.25,
});

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/**
 * Applies soft adaptive illumination normalization + gentle contrast-boosted grayscale
 * (keeps smooth anti-aliased strokes and never turns shadowed white plates completely black).
 */
const applySoftAdaptivePlateContrast = (imageData, width, height) => {
  const data = imageData.data;
  const pixelCount = width * height;
  const gray = new Uint8Array(pixelCount);

  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }

  // Build integral image for fast local background illumination estimation
  const stride = width + 1;
  const integral = new Uint32Array((height + 1) * stride);
  for (let y = 0; y < height; y += 1) {
    let rowSum = 0;
    const rowOffset = y * width;
    const intRow = (y + 1) * stride;
    const prevIntRow = y * stride;
    for (let x = 0; x < width; x += 1) {
      rowSum += gray[rowOffset + x];
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(12, Math.min(40, Math.round(Math.min(width, height) * 0.22)));
  const normalized = new Uint8Array(pixelCount);
  const hist = new Uint32Array(256);

  // Softly blend raw grayscale (55%) with local-mean-normalized grayscale (45%)
  // so shadows vanish gently without harsh 1-bit black blotches
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    const intY0 = y0 * stride;
    const intY1 = (y1 + 1) * stride;
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const localSum =
        integral[intY1 + x1 + 1] -
        integral[intY0 + x1 + 1] -
        integral[intY1 + x0] +
        integral[intY0 + x0];
      const localMean = localSum / area;
      const p = y * width + x;
      const raw = gray[p];
      // Push pixels relative to local background softly toward clean white paper
      const localAdjusted = Math.max(0, Math.min(255, 200 + (raw - localMean) * 1.45));
      const blended = Math.round(raw * 0.45 + localAdjusted * 0.55);
      normalized[p] = blended;
      hist[blended] += 1;
    }
  }

  // Gentle 2nd-98th percentile contrast stretch (preserves smooth anti-aliased edges)
  const lowTarget = Math.floor(pixelCount * 0.02);
  const highTarget = Math.floor(pixelCount * 0.98);
  let cum = 0;
  let minVal = 0;
  for (let i = 0; i < 256; i += 1) {
    cum += hist[i];
    if (cum >= lowTarget) {
      minVal = i;
      break;
    }
  }
  cum = 0;
  let maxVal = 255;
  for (let i = 255; i >= 0; i -= 1) {
    cum += hist[i];
    if (cum >= pixelCount - highTarget) {
      maxVal = i;
      break;
    }
  }

  const range = Math.max(28, maxVal - minVal);
  let darkCount = 0;
  const stretched = new Uint8Array(pixelCount);
  for (let p = 0; p < pixelCount; p += 1) {
    let v = ((normalized[p] - minVal) / range) * 255;
    v = (v - 128) * 1.22 + 128;
    const clamped = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    stretched[p] = clamped;
    if (clamped < 110) darkCount += 1;
  }

  // Auto-invert only genuinely dark-background plates (white text on black plate)
  const invert = darkCount / pixelCount > 0.72;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const out = invert ? 255 - stretched[p] : stretched[p];
    data[i] = out;
    data[i + 1] = out;
    data[i + 2] = out;
    data[i + 3] = 255;
  }
};

/**
 * Crops the rotated vehicle image to the selected normalized rectangle,
 * upscales 2x-3x, and applies soft adaptive contrast-boosted grayscale
 * with a clean white quiet-zone border (readable even on shadowed plates).
 */
export const preprocessPlateCanvas = async (file, rotation = 0, cropRect = AUTO_PLATE_CROP) => {
  const deg = normalizeRotation(rotation);
  const { source, width: rawW, height: rawH, cleanup } = await loadImageElement(file);

  try {
    if (!rawW || !rawH) throw new Error('Image has invalid dimensions.');

    const maxFullDim = 2000;
    const baseScale = Math.min(1, maxFullDim / Math.max(rawW, rawH));
    const drawW = Math.max(1, Math.round(rawW * baseScale));
    const drawH = Math.max(1, Math.round(rawH * baseScale));
    const swapDims = deg === 90 || deg === 270;

    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = swapDims ? drawH : drawW;
    fullCanvas.height = swapDims ? drawW : drawH;
    const fullCtx = fullCanvas.getContext('2d');
    if (!fullCtx) throw new Error('Canvas 2D context is unavailable.');

    fullCtx.fillStyle = '#FFFFFF';
    fullCtx.fillRect(0, 0, fullCanvas.width, fullCanvas.height);
    fullCtx.save();
    fullCtx.translate(fullCanvas.width / 2, fullCanvas.height / 2);
    fullCtx.rotate((deg * Math.PI) / 180);
    fullCtx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    fullCtx.restore();

    const nx = clamp01(cropRect?.x ?? AUTO_PLATE_CROP.x);
    const ny = clamp01(cropRect?.y ?? AUTO_PLATE_CROP.y);
    const nw = Math.max(0.05, Math.min(1 - nx, Number(cropRect?.width ?? AUTO_PLATE_CROP.width)));
    const nh = Math.max(0.05, Math.min(1 - ny, Number(cropRect?.height ?? AUTO_PLATE_CROP.height)));

    const sx = Math.floor(nx * fullCanvas.width);
    const sy = Math.floor(ny * fullCanvas.height);
    const sw = Math.max(16, Math.round(nw * fullCanvas.width));
    const sh = Math.max(12, Math.round(nh * fullCanvas.height));

    let upscale = sw < 420 ? 3 : 2;
    if (sw * upscale > 1800) {
      upscale = Math.max(1, 1800 / sw);
    }

    const pad = 18;
    const targetW = Math.max(40, Math.round(sw * upscale));
    const targetH = Math.max(24, Math.round(sh * upscale));

    const plateCanvas = document.createElement('canvas');
    plateCanvas.width = targetW + pad * 2;
    plateCanvas.height = targetH + pad * 2;

    const pCtx = plateCanvas.getContext('2d', { willReadFrequently: true });
    if (!pCtx) throw new Error('Canvas 2D context is unavailable.');

    pCtx.fillStyle = '#FFFFFF';
    pCtx.fillRect(0, 0, plateCanvas.width, plateCanvas.height);
    pCtx.imageSmoothingEnabled = true;
    pCtx.imageSmoothingQuality = 'high';
    pCtx.drawImage(fullCanvas, sx, sy, sw, sh, pad, pad, targetW, targetH);

    // Soft adaptive illumination normalization + gentle contrast grayscale
    const imgData = pCtx.getImageData(pad, pad, targetW, targetH);
    applySoftAdaptivePlateContrast(imgData, targetW, targetH);
    pCtx.putImageData(imgData, pad, pad);

    let previewDataUrl = '';
    try {
      previewDataUrl = plateCanvas.toDataURL('image/png');
    } catch {
      previewDataUrl = '';
    }

    return {
      canvas: plateCanvas,
      previewDataUrl,
      cropRect: { x: nx, y: ny, width: nw, height: nh },
    };
  } finally {
    cleanup();
  }
};

/**
 * Strips short 1-2 character noise fragments (e.g. "A 9", "I S", "8", "SS")
 * before displaying raw OCR text or parsing plate numbers.
 */
export const cleanPlateOcrText = (raw = '') => {
  const lines = normalizeOcrText(raw)
    .toUpperCase()
    .split('\n')
    .map((line) => line.replace(/[^A-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const cleanedLines = [];
  for (const line of lines) {
    const tokens = line.split(' ').filter(Boolean);
    const compactLen = line.replace(/\s+/g, '').length;
    if (compactLen < 3) continue;

    // Drop lines composed solely of 1-2 char garbage fragments unless joining forms a valid plate
    const hasMeaningfulToken = tokens.some((t) => t.length >= 3);
    const looksLikeSpacedPlate =
      tokens.length >= 3 &&
      compactLen >= 7 &&
      compactLen <= 13 &&
      /[0-9]/.test(line) &&
      /[A-Z]/.test(line);

    if (!hasMeaningfulToken && !looksLikeSpacedPlate) continue;

    // Remove isolated 1-char stray tokens at line boundaries (like "I KA14AB1234 8")
    const trimmedTokens = tokens.filter((tok, idx) => {
      if (tok.length >= 2) return true;
      // Keep single-letter series token only if surrounded by alphanumeric tokens
      return idx > 0 && idx < tokens.length - 1;
    });

    const finalLine = trimmedTokens.join(' ').trim();
    if (finalLine.replace(/\s+/g, '').length >= 3) {
      cleanedLines.push(finalLine);
    }
  }

  return cleanedLines.join('\n').trim();
};

/**
 * Runs local HTML Canvas dominant color detection on the FULL-car photo
 * + Tesseract.js v7 OCR ONLY on the cropped, thresholded number-plate region
 * using PSM '7' (single text line) and strict alphanumeric whitelist.
 */
export const runVehicleOcr = async (file, optionsOrCallback = {}) => {
  if (!file || !file.type?.startsWith('image/')) {
    throw new Error('Auto-detection supports image files (JPG, PNG, WebP).');
  }

  const options =
    typeof optionsOrCallback === 'function'
      ? { rotation: 0, onProgress: optionsOrCallback }
      : optionsOrCallback || {};

  const rotation = normalizeRotation(options.rotation || 0);
  const useFullPhoto = Boolean(options.useFullPhoto);
  const allowFullFallback = options.allowFullFallback !== false;
  const cropRect = options.cropRect || AUTO_PLATE_CROP;
  const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;

  if (onProgress) {
    onProgress({ status: 'detecting color', progress: 8 });
  }

  // 1. Always run Canvas Color Detection on the FULL-car photo (NOT the cropped plate)
  const colorMeta = await detectDominantVehicleColor(file, rotation).catch(() => null);

  if (onProgress) {
    onProgress({ status: 'preprocessing plate', progress: 16 });
  }

  // 2. Prepare canvas: cropped soft-contrast grayscale plate OR full photo
  let ocrCanvas;
  let platePreviewUrl = '';
  let appliedCrop = null;

  if (useFullPhoto) {
    ocrCanvas = await preprocessImageToCanvas(file, rotation);
  } else {
    const cropped = await preprocessPlateCanvas(file, rotation, cropRect);
    ocrCanvas = cropped.canvas;
    platePreviewUrl = cropped.previewDataUrl;
    appliedCrop = cropped.cropRect;
  }

  let rawCropOutput = '';
  let rawFallbackOutput = '';
  let usedFullFallback = false;
  let ocrError = '';
  let scanPhase = 'primary';

  const worker = await Tesseract.createWorker('eng', 1, {
    logger: (msg) => {
      if (onProgress && msg.status) {
        const rawPct = typeof msg.progress === 'number' ? msg.progress : 0;
        if (scanPhase === 'fallback') {
          const scaledPct =
            msg.status === 'recognizing text'
              ? Math.min(99, Math.round(70 + rawPct * 29))
              : 69;
          onProgress({ status: 'fallback full scan', progress: scaledPct });
        } else {
          const scaledPct =
            msg.status === 'recognizing text'
              ? Math.min(68, Math.round(28 + rawPct * 40))
              : Math.min(27, Math.round(18 + rawPct * 9));
          onProgress({ status: msg.status, progress: scaledPct });
        }
      }
    },
  });

  let parsed = { rawText: '', matchedCount: 0, fields: { registrationNumber: '', makeModel: '', vehicleType: '' } };

  try {
    await worker.setParameters({
      tessedit_pageseg_mode: useFullPhoto ? '3' : '7',
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ',
    });
    const result = await worker.recognize(ocrCanvas);
    rawCropOutput = result?.data?.text || '';

    const cleanedPrimary = cleanPlateOcrText(rawCropOutput);
    parsed = parseVehiclePhotoText(cleanedPrimary);
    if (!parsed.fields.registrationNumber && !useFullPhoto) {
      const squashed = rawCropOutput.toUpperCase().replace(/[^A-Z0-9]/g, '');
      const plateFromSquashed = extractVehicleRegNumber(squashed);
      if (plateFromSquashed) {
        parsed = {
          ...parsed,
          fields: { ...parsed.fields, registrationNumber: plateFromSquashed },
        };
      }
    }

    // 3. Automatic Fallback: if cropped plate scan missed a valid plate,
    // reuse the same worker to run a quick full-image scan (PSM 3, soft grayscale, NO hard threshold)
    if (!useFullPhoto && allowFullFallback && !parsed.fields.registrationNumber) {
      usedFullFallback = true;
      scanPhase = 'fallback';
      if (onProgress) {
        onProgress({ status: 'fallback full scan', progress: 68 });
      }
      const fullCanvas = await preprocessImageToCanvas(file, rotation);
      await worker.setParameters({
        tessedit_pageseg_mode: '3',
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ',
      });
      const fallbackResult = await worker.recognize(fullCanvas);
      rawFallbackOutput = fallbackResult?.data?.text || '';
      const cleanedFallback = cleanPlateOcrText(rawFallbackOutput);
      const fallbackParsed = parseVehiclePhotoText(cleanedFallback);

      parsed = {
        rawText: cleanedFallback,
        fields: {
          registrationNumber:
            fallbackParsed.fields.registrationNumber || parsed.fields.registrationNumber,
          makeModel: fallbackParsed.fields.makeModel || parsed.fields.makeModel,
          vehicleType: fallbackParsed.fields.vehicleType || parsed.fields.vehicleType,
        },
      };
    }
  } catch (err) {
    ocrError = err?.message || 'OCR text engine failed on this photo.';
  } finally {
    await worker.terminate().catch(() => {});
  }

  const cleanedCrop = cleanPlateOcrText(rawCropOutput);
  const cleanedFallback = cleanPlateOcrText(rawFallbackOutput);
  const displayRawText = usedFullFallback
    ? [
        cleanedCrop ? `[Plate Crop]:\n${cleanedCrop}` : '[Plate Crop]: (no clear plate)',
        cleanedFallback ? `[Full Photo Fallback]:\n${cleanedFallback}` : '[Full Photo Fallback]: (no clear text)',
      ].join('\n\n')
    : cleanedCrop;

  const colorName = colorMeta?.name || '';
  const matchedCount = [
    parsed.fields.registrationNumber,
    colorName,
    parsed.fields.vehicleType,
    parsed.fields.makeModel,
  ].filter(Boolean).length;

  return {
    rawText: displayRawText,
    matchedCount,
    ocrError,
    rotation,
    platePreviewUrl,
    appliedCrop,
    usedFullPhoto: useFullPhoto,
    usedFullFallback,
    fields: {
      ...parsed.fields,
      color: colorName,
      colorMeta,
    },
  };
};
