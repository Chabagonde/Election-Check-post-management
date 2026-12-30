import { z } from 'zod';
import {
  INSPECTION_STATUSES,
  PASSENGER_ROLES,
  VEHICLE_CATEGORIES,
  VEHICLE_TYPES,
  VIOLATION_STATUSES_ON_INSPECTION,
} from '../utils/constants.js';
import {
  dateRangeQueryFields,
  idParamSchema,
  optionalDateString,
  paginationQueryFields,
} from './commonValidator.js';

export const createVehicleSchema = {
  body: z.object({
    registrationNumber: z.string().trim().min(4).max(20),
    vehicleCategory: z.enum(VEHICLE_CATEGORIES),
    vehicleType: z.enum(VEHICLE_TYPES),
    makeModel: z.string().trim().max(100).optional().nullable(),
    color: z.string().trim().max(40).optional().nullable(),
    ownerName: z.string().trim().max(100).optional().nullable(),
  }),
};

export const updateVehicleSchema = {
  params: idParamSchema,
  body: z
    .object({
      vehicleCategory: z.enum(VEHICLE_CATEGORIES).optional(),
      vehicleType: z.enum(VEHICLE_TYPES).optional(),
      makeModel: z.string().trim().max(100).optional().nullable(),
      color: z.string().trim().max(40).optional().nullable(),
      ownerName: z.string().trim().max(100).optional().nullable(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const listVehiclesSchema = {
  query: z.object({
    search: z.string().trim().max(50).optional(),
    vehicleCategory: z.enum(VEHICLE_CATEGORIES).optional(),
    vehicleType: z.enum(VEHICLE_TYPES).optional(),
    ...paginationQueryFields,
  }),
};

export const createInspectionSchema = {
  body: z
    .object({
      vehicleId: z.string().trim().min(1).max(64).optional(),
      vehicle: z
        .object({
          registrationNumber: z.string().trim().min(4).max(20),
          vehicleCategory: z.enum(VEHICLE_CATEGORIES).optional(),
          vehicleType: z.enum(VEHICLE_TYPES),
          makeModel: z.string().trim().max(100).optional().nullable(),
          color: z.string().trim().max(40).optional().nullable(),
          ownerName: z.string().trim().max(100).optional().nullable(),
        })
        .optional(),
      checkPostId: z.string().trim().min(1).max(64),
      driverId: z.string().trim().min(1).max(64).optional(),
      driver: z
        .object({
          fullName: z.string().trim().min(2).max(120),
          contactNumber: z.string().trim().min(5).max(25).optional().nullable(),
          drivingLicenceRef: z.string().trim().max(50).optional().nullable(),
          remarks: z.string().trim().max(300).optional().nullable(),
        })
        .optional(),
      passengerCount: z.coerce.number().int().min(0).max(200).optional(),
      passengerDetails: z.string().trim().max(500).optional().nullable(),
      purposeOfTravel: z.string().trim().max(200).optional().nullable(),
      destinationPlace: z.string().trim().max(200).optional().nullable(),
      isGoodsVehicle: z.boolean().optional(),
      goodsDescription: z.string().trim().max(600).optional().nullable(),
      goodsQuantity: z.string().trim().max(120).optional().nullable(),
      inspectionDate: optionalDateString,
      inspectionTime: z
        .string()
        .trim()
        .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'inspectionTime must be in HH:MM or HH:MM:SS format')
        .optional(),
      remarks: z.string().trim().max(1000).optional().nullable(),
      inspectionStatus: z.enum(INSPECTION_STATUSES).optional(),
      violationStatus: z.enum(VIOLATION_STATUSES_ON_INSPECTION).optional(),
    })
    .refine((data) => Boolean(data.vehicleId || data.vehicle), {
      message: 'Either vehicleId or vehicle details must be provided',
      path: ['vehicleId'],
    })
    .refine(
      (data) => !data.isGoodsVehicle || Boolean(data.goodsDescription && data.goodsDescription.trim().length > 0),
      {
        message: 'Please describe what goods/items the goods vehicle is carrying.',
        path: ['goodsDescription'],
      }
    ),
};

export const updateInspectionSchema = {
  params: idParamSchema,
  body: z
    .object({
      passengerCount: z.coerce.number().int().min(0).max(200).optional(),
      remarks: z.string().trim().max(1000).optional().nullable(),
      inspectionStatus: z.enum(INSPECTION_STATUSES).optional(),
      violationStatus: z.enum(VIOLATION_STATUSES_ON_INSPECTION).optional(),
      driverId: z.string().trim().min(1).max(64).optional().nullable(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const listInspectionsSchema = {
  query: z.object({
    search: z.string().trim().max(100).optional(),
    referenceNumber: z.string().trim().max(50).optional(),
    vehicleRegistration: z.string().trim().max(30).optional(),
    vehicleType: z.enum(VEHICLE_TYPES).optional(),
    driverName: z.string().trim().max(100).optional(),
    checkPostId: z.string().trim().optional(),
    districtId: z.string().trim().optional(),
    officerId: z.string().trim().optional(),
    inspectionStatus: z.enum(INSPECTION_STATUSES).optional(),
    violationStatus: z.enum(VIOLATION_STATUSES_ON_INSPECTION).optional(),
    date: optionalDateString,
    ...dateRangeQueryFields,
    ...paginationQueryFields,
  }),
};

export const addDriverSchema = {
  body: z.object({
    inspectionId: z.string().trim().min(1).max(64).optional(),
    fullName: z.string().trim().min(2).max(120),
    contactNumber: z.string().trim().min(7).max(20).optional().nullable(),
    drivingLicenceRef: z.string().trim().max(50).optional().nullable(),
    remarks: z.string().trim().max(300).optional().nullable(),
  }),
};

export const updateDriverSchema = {
  params: idParamSchema,
  body: z
    .object({
      fullName: z.string().trim().min(2).max(120).optional(),
      contactNumber: z.string().trim().min(7).max(20).optional().nullable(),
      drivingLicenceRef: z.string().trim().max(50).optional().nullable(),
      remarks: z.string().trim().max(300).optional().nullable(),
    })
    .refine((obj) => Object.keys(obj).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const addPassengerSchema = {
  body: z.object({
    inspectionId: z.string().trim().min(1).max(64),
    fullName: z.string().trim().min(2).max(120),
    contactReference: z.string().trim().max(40).optional().nullable(),
    roleLabel: z.enum(PASSENGER_ROLES).optional(),
    remarks: z.string().trim().max(300).optional().nullable(),
  }),
};

export const listDriversSchema = {
  query: z.object({
    search: z.string().trim().max(100).optional(),
    inspectionId: z.string().trim().optional(),
    ...paginationQueryFields,
  }),
};

export const listPassengersSchema = {
  query: z.object({
    inspectionId: z.string().trim().optional(),
    search: z.string().trim().max(100).optional(),
    ...paginationQueryFields,
  }),
};
