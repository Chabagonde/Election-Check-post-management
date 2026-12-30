import crypto from 'node:crypto';
import { CHECK_POST_CODE_MAP, VEHICLE_TYPE_CODES } from './constants.js';

const formatDatePart = (date = new Date()) => {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
};

export const formatDDMM = (date = new Date()) => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}${month}`;
};

export const resolveCheckPostCode2 = (rawCode = '') => {
  const upper = String(rawCode).toUpperCase().replace(/[^A-Z]/g, '');
  if (CHECK_POST_CODE_MAP[upper]) return CHECK_POST_CODE_MAP[upper];
  for (const key of Object.keys(CHECK_POST_CODE_MAP)) {
    if (String(rawCode).toUpperCase().includes(key)) return key;
  }
  return (upper.slice(0, 2) || 'CP').padEnd(2, 'X');
};

export const resolveVehicleTypeCode2 = (vehicleType = '') => {
  return VEHICLE_TYPE_CODES[String(vehicleType).toUpperCase()] || 'OT';
};

/**
 * Formats an exact Module 2 Inspection Reference Number:
 *   [CP:2][VT:2]-[DDMM]-[Sequence:3]
 * Example: SG6W-2912-007
 * Uses hyphens (-) only — never #, /, or ?.
 */
export const formatModule2InspectionRef = ({ checkPostCode, vehicleType, date, sequence }) => {
  const cp = resolveCheckPostCode2(checkPostCode);
  const vt = resolveVehicleTypeCode2(vehicleType);
  const ddmm = formatDDMM(date);
  const seq = String(sequence).padStart(3, '0');
  return `${cp}${vt}-${ddmm}-${seq}`;
};

export const generateReferenceNumber = (prefix) => {
  const datePart = formatDatePart();
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${randomPart}`;
};

export const generateInspectionRef = () => generateReferenceNumber('INSP');
export const generateEvidenceRef = () => generateReferenceNumber('EVD');
export const generateViolationRef = () => generateReferenceNumber('VIO');
export const generateIncidentRef = () => generateReferenceNumber('INC');
export const generateCashInspectionRef = () => generateReferenceNumber('CASH');
export const generateGoodsInspectionRef = () => generateReferenceNumber('GOODS');
export const generateCheckPostCode = (districtCode = 'GEN') => {
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CP-${districtCode}-${suffix}`;
};
