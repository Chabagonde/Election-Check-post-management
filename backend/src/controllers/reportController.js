import prisma from '../config/database.js';
import { getAuthorizedCheckPostIds } from '../services/accessService.js';
import { recordAudit } from '../services/auditService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { toCsv } from '../utils/csv.js';

const buildDateFilter = (startDate, endDate) => {
  if (!startDate && !endDate) return undefined;
  const filter = {};
  if (startDate) filter.gte = new Date(startDate);
  if (endDate) {
    const end = new Date(endDate);
    end.setUTCHours(23, 59, 59, 999);
    filter.lte = end;
  }
  return filter;
};

const resolveCheckPostFilter = async (user, districtId, checkPostId) => {
  const authorizedIds = await getAuthorizedCheckPostIds(user);
  const filter = {};

  if (authorizedIds !== null) {
    filter.checkPostId = { in: authorizedIds };
  }

  if (checkPostId) {
    if (authorizedIds !== null && !authorizedIds.includes(checkPostId)) {
      throw new AppError('Access denied for the requested check post.', 403);
    }
    filter.checkPostId = checkPostId;
  }

  if (districtId) {
    filter.checkPost = { districtId };
  }

  return filter;
};

const deliverReport = async ({ res, req, reportName, headers, rows, format, meta = {} }) => {
  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.REPORT_EXPORTED,
    entityType: 'Report',
    entityRef: reportName,
    changes: { format, rowCount: rows.length, ...meta },
    req,
  });

  if (format === 'csv') {
    const csvContent = toCsv(headers, rows);
    const filename = `${reportName}-${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(csvContent);
  }

  return sendSuccess(res, `${reportName} report generated successfully`, {
    reportName,
    generatedAt: new Date().toISOString(),
    rowCount: rows.length,
    filters: meta,
    rows,
  });
};

export const getDistrictReport = asyncHandler(async (req, res) => {
  const { districtId, startDate, endDate, format = 'json' } = req.validated.query;
  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const dateFilter = buildDateFilter(startDate, endDate);

  const districts = await prisma.district.findMany({
    where: {
      ...(districtId ? { id: districtId } : {}),
      ...(authorizedIds === null
        ? {}
        : { checkPosts: { some: { id: { in: authorizedIds } } } }),
    },
    include: {
      checkPosts: {
        where: authorizedIds === null ? {} : { id: { in: authorizedIds } },
        select: {
          id: true,
          operationalStatus: true,
          _count: {
            select: {
              inspections: dateFilter ? { where: { inspectionDate: dateFilter } } : true,
              violations: dateFilter ? { where: { occurredAt: dateFilter } } : true,
              incidents: dateFilter ? { where: { occurredAt: dateFilter } } : true,
            },
          },
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  const rows = districts.map((d) => ({
    districtCode: d.code,
    districtName: d.name,
    totalCheckPosts: d.checkPosts.length,
    activeCheckPosts: d.checkPosts.filter((cp) => cp.operationalStatus === 'ACTIVE').length,
    totalInspections: d.checkPosts.reduce((sum, cp) => sum + cp._count.inspections, 0),
    totalViolations: d.checkPosts.reduce((sum, cp) => sum + cp._count.violations, 0),
    totalIncidents: d.checkPosts.reduce((sum, cp) => sum + cp._count.incidents, 0),
  }));

  return deliverReport({
    res,
    req,
    reportName: 'district-inspection-report',
    format,
    meta: { districtId, startDate, endDate },
    headers: [
      { key: 'districtCode', label: 'District Code' },
      { key: 'districtName', label: 'District Name' },
      { key: 'totalCheckPosts', label: 'Total Check Posts' },
      { key: 'activeCheckPosts', label: 'Active Check Posts' },
      { key: 'totalInspections', label: 'Total Inspections' },
      { key: 'totalViolations', label: 'Total Violations' },
      { key: 'totalIncidents', label: 'Total Incidents' },
    ],
    rows,
  });
});

export const getCheckPostReport = asyncHandler(async (req, res) => {
  const { districtId, checkPostId, status, startDate, endDate, format = 'json' } =
    req.validated.query;
  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const dateFilter = buildDateFilter(startDate, endDate);

  const where = {
    ...(authorizedIds === null ? {} : { id: { in: authorizedIds } }),
    ...(checkPostId ? { id: checkPostId } : {}),
    ...(districtId ? { districtId } : {}),
    ...(status ? { operationalStatus: status } : {}),
  };

  const checkPosts = await prisma.checkPost.findMany({
    where,
    include: {
      district: { select: { name: true, code: true } },
      _count: {
        select: {
          assignments: { where: { isActive: true } },
          inspections: dateFilter ? { where: { inspectionDate: dateFilter } } : true,
          violations: dateFilter ? { where: { occurredAt: dateFilter } } : true,
          incidents: dateFilter ? { where: { occurredAt: dateFilter } } : true,
        },
      },
    },
    orderBy: { name: 'asc' },
  });

  const rows = checkPosts.map((cp) => ({
    checkPostCode: cp.checkPostCode,
    checkPostName: cp.name,
    districtName: cp.district.name,
    operationalStatus: cp.operationalStatus,
    activeOfficers: cp._count.assignments,
    totalInspections: cp._count.inspections,
    totalViolations: cp._count.violations,
    totalIncidents: cp._count.incidents,
  }));

  return deliverReport({
    res,
    req,
    reportName: 'checkpost-inspection-report',
    format,
    meta: { districtId, checkPostId, status, startDate, endDate },
    headers: [
      { key: 'checkPostCode', label: 'Check Post Code' },
      { key: 'checkPostName', label: 'Check Post Name' },
      { key: 'districtName', label: 'District' },
      { key: 'operationalStatus', label: 'Status' },
      { key: 'activeOfficers', label: 'Active Officers' },
      { key: 'totalInspections', label: 'Inspections' },
      { key: 'totalViolations', label: 'Violations' },
      { key: 'totalIncidents', label: 'Incidents' },
    ],
    rows,
  });
});

export const getVehicleInspectionReport = asyncHandler(async (req, res) => {
  const { districtId, checkPostId, status, startDate, endDate, format = 'json' } =
    req.validated.query;
  const scopeFilter = await resolveCheckPostFilter(req.user, districtId, checkPostId);
  const dateFilter = buildDateFilter(startDate, endDate);

  const inspections = await prisma.inspection.findMany({
    where: {
      ...scopeFilter,
      ...(status ? { inspectionStatus: status } : {}),
      ...(dateFilter ? { inspectionDate: dateFilter } : {}),
    },
    include: {
      vehicle: true,
      checkPost: { include: { district: { select: { name: true } } } },
      officer: { select: { fullName: true, badgeNumber: true } },
    },
    orderBy: { inspectionDate: 'desc' },
    take: 500,
  });

  const rows = inspections.map((i) => ({
    referenceNumber: i.referenceNumber,
    registrationNumber: i.vehicle.registrationNumber,
    vehicleCategory: i.vehicle.vehicleCategory,
    vehicleType: i.vehicle.vehicleType,
    districtName: i.checkPost.district.name,
    checkPostCode: i.checkPost.checkPostCode,
    officerName: i.officer.fullName,
    inspectionDate: i.inspectionDate.toISOString(),
    inspectionTime: i.inspectionTime,
    inspectionStatus: i.inspectionStatus,
    violationStatus: i.violationStatus,
    isSimulated: i.isSimulated,
  }));

  return deliverReport({
    res,
    req,
    reportName: 'vehicle-inspection-report',
    format,
    meta: { districtId, checkPostId, status, startDate, endDate },
    headers: [
      { key: 'referenceNumber', label: 'Inspection Ref' },
      { key: 'registrationNumber', label: 'Vehicle Reg' },
      { key: 'vehicleCategory', label: 'Category' },
      { key: 'vehicleType', label: 'Type' },
      { key: 'districtName', label: 'District' },
      { key: 'checkPostCode', label: 'Check Post' },
      { key: 'officerName', label: 'Officer' },
      { key: 'inspectionDate', label: 'Date' },
      { key: 'inspectionTime', label: 'Time' },
      { key: 'inspectionStatus', label: 'Inspection Status' },
      { key: 'violationStatus', label: 'Violation Status' },
      { key: 'isSimulated', label: 'Simulated Demo' },
    ],
    rows,
  });
});

export const getViolationReport = asyncHandler(async (req, res) => {
  const { districtId, checkPostId, status, startDate, endDate, format = 'json' } =
    req.validated.query;
  const scopeFilter = await resolveCheckPostFilter(req.user, districtId, checkPostId);
  const dateFilter = buildDateFilter(startDate, endDate);

  const violations = await prisma.violation.findMany({
    where: {
      ...scopeFilter,
      ...(status ? { status } : {}),
      ...(dateFilter ? { occurredAt: dateFilter } : {}),
    },
    include: {
      checkPost: { include: { district: { select: { name: true } } } },
      reportingOfficer: { select: { fullName: true } },
    },
    orderBy: { occurredAt: 'desc' },
    take: 500,
  });

  const rows = violations.map((v) => ({
    referenceNumber: v.referenceNumber,
    category: v.category,
    severity: v.severity,
    status: v.status,
    vehicleRegistration: v.vehicleRegistration,
    districtName: v.checkPost.district.name,
    checkPostCode: v.checkPost.checkPostCode,
    reportingOfficer: v.reportingOfficer.fullName,
    occurredAt: v.occurredAt.toISOString(),
    description: v.description,
  }));

  return deliverReport({
    res,
    req,
    reportName: 'violation-report',
    format,
    meta: { districtId, checkPostId, status, startDate, endDate },
    headers: [
      { key: 'referenceNumber', label: 'Violation Ref' },
      { key: 'category', label: 'Category' },
      { key: 'severity', label: 'Severity' },
      { key: 'status', label: 'Status' },
      { key: 'vehicleRegistration', label: 'Vehicle Reg' },
      { key: 'districtName', label: 'District' },
      { key: 'checkPostCode', label: 'Check Post' },
      { key: 'reportingOfficer', label: 'Officer' },
      { key: 'occurredAt', label: 'Occurred At' },
      { key: 'description', label: 'Description' },
    ],
    rows,
  });
});

export const getIncidentReport = asyncHandler(async (req, res) => {
  const { districtId, checkPostId, status, startDate, endDate, format = 'json' } =
    req.validated.query;
  const scopeFilter = await resolveCheckPostFilter(req.user, districtId, checkPostId);
  const dateFilter = buildDateFilter(startDate, endDate);

  const incidents = await prisma.incident.findMany({
    where: {
      ...scopeFilter,
      ...(status ? { status } : {}),
      ...(dateFilter ? { occurredAt: dateFilter } : {}),
    },
    include: {
      checkPost: { include: { district: { select: { name: true } } } },
      reportedBy: { select: { fullName: true } },
      assignedTo: { select: { fullName: true } },
    },
    orderBy: { occurredAt: 'desc' },
    take: 500,
  });

  const rows = incidents.map((inc) => ({
    referenceNumber: inc.referenceNumber,
    title: inc.title,
    severity: inc.severity,
    status: inc.status,
    districtName: inc.checkPost.district.name,
    checkPostCode: inc.checkPost.checkPostCode,
    reportedBy: inc.reportedBy.fullName,
    assignedTo: inc.assignedTo?.fullName || 'Unassigned',
    occurredAt: inc.occurredAt.toISOString(),
  }));

  return deliverReport({
    res,
    req,
    reportName: 'incident-report',
    format,
    meta: { districtId, checkPostId, status, startDate, endDate },
    headers: [
      { key: 'referenceNumber', label: 'Incident Ref' },
      { key: 'title', label: 'Title' },
      { key: 'severity', label: 'Severity' },
      { key: 'status', label: 'Status' },
      { key: 'districtName', label: 'District' },
      { key: 'checkPostCode', label: 'Check Post' },
      { key: 'reportedBy', label: 'Reported By' },
      { key: 'assignedTo', label: 'Assigned To' },
      { key: 'occurredAt', label: 'Occurred At' },
    ],
    rows,
  });
});

export const getCashInspectionReport = asyncHandler(async (req, res) => {
  const { districtId, checkPostId, status, startDate, endDate, format = 'json' } =
    req.validated.query;
  const inspectionFilter = await resolveCheckPostFilter(req.user, districtId, checkPostId);
  const dateFilter = buildDateFilter(startDate, endDate);

  const records = await prisma.cashInspection.findMany({
    where: {
      ...(Object.keys(inspectionFilter).length > 0 ? { inspection: inspectionFilter } : {}),
      ...(status ? { reviewStatus: status } : {}),
      ...(dateFilter ? { inspectedAt: dateFilter } : {}),
    },
    include: {
      inspection: {
        select: {
          referenceNumber: true,
          checkPost: { include: { district: { select: { name: true } } } },
        },
      },
      officer: { select: { fullName: true } },
    },
    orderBy: { inspectedAt: 'desc' },
    take: 500,
  });

  const rows = records.map((r) => ({
    referenceNumber: r.referenceNumber,
    inspectionRef: r.inspection.referenceNumber,
    districtName: r.inspection.checkPost.district.name,
    checkPostCode: r.inspection.checkPost.checkPostCode,
    officerName: r.officer.fullName,
    currency: r.currency,
    declaredAmount: r.declaredAmount,
    inspectedAmount: r.inspectedAmount,
    discrepancyAmount: r.discrepancyAmount,
    hasDiscrepancy: r.hasDiscrepancy,
    reviewStatus: r.reviewStatus,
    inspectedAt: r.inspectedAt.toISOString(),
  }));

  return deliverReport({
    res,
    req,
    reportName: 'cash-inspection-report',
    format,
    meta: { districtId, checkPostId, status, startDate, endDate },
    headers: [
      { key: 'referenceNumber', label: 'Cash Inspection Ref' },
      { key: 'inspectionRef', label: 'Inspection Ref' },
      { key: 'districtName', label: 'District' },
      { key: 'checkPostCode', label: 'Check Post' },
      { key: 'officerName', label: 'Officer' },
      { key: 'currency', label: 'Currency' },
      { key: 'declaredAmount', label: 'Declared Amount' },
      { key: 'inspectedAmount', label: 'Inspected Amount' },
      { key: 'discrepancyAmount', label: 'Discrepancy' },
      { key: 'hasDiscrepancy', label: 'Has Discrepancy' },
      { key: 'reviewStatus', label: 'Review Status' },
      { key: 'inspectedAt', label: 'Inspected At' },
    ],
    rows,
  });
});

export const getGoodsInspectionReport = asyncHandler(async (req, res) => {
  const { districtId, checkPostId, status, startDate, endDate, format = 'json' } =
    req.validated.query;
  const inspectionFilter = await resolveCheckPostFilter(req.user, districtId, checkPostId);
  const dateFilter = buildDateFilter(startDate, endDate);

  const records = await prisma.goodsInspection.findMany({
    where: {
      ...(Object.keys(inspectionFilter).length > 0 ? { inspection: inspectionFilter } : {}),
      ...(status ? { reviewStatus: status } : {}),
      ...(dateFilter ? { createdAt: dateFilter } : {}),
    },
    include: {
      inspection: {
        select: {
          referenceNumber: true,
          checkPost: { include: { district: { select: { name: true } } } },
        },
      },
      vehicle: { select: { registrationNumber: true } },
      officer: { select: { fullName: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  const rows = records.map((r) => ({
    referenceNumber: r.referenceNumber,
    inspectionRef: r.inspection.referenceNumber,
    vehicleRegistration: r.vehicle.registrationNumber,
    districtName: r.inspection.checkPost.district.name,
    checkPostCode: r.inspection.checkPost.checkPostCode,
    goodsDescription: r.goodsDescription,
    quantity: r.quantity,
    unit: r.unit,
    estimatedValue: r.estimatedValue,
    hasDiscrepancy: r.hasDiscrepancy,
    reviewStatus: r.reviewStatus,
    officerName: r.officer.fullName,
  }));

  return deliverReport({
    res,
    req,
    reportName: 'goods-inspection-report',
    format,
    meta: { districtId, checkPostId, status, startDate, endDate },
    headers: [
      { key: 'referenceNumber', label: 'Goods Inspection Ref' },
      { key: 'inspectionRef', label: 'Inspection Ref' },
      { key: 'vehicleRegistration', label: 'Vehicle Reg' },
      { key: 'districtName', label: 'District' },
      { key: 'checkPostCode', label: 'Check Post' },
      { key: 'goodsDescription', label: 'Description' },
      { key: 'quantity', label: 'Quantity' },
      { key: 'unit', label: 'Unit' },
      { key: 'estimatedValue', label: 'Estimated Value' },
      { key: 'hasDiscrepancy', label: 'Has Discrepancy' },
      { key: 'reviewStatus', label: 'Review Status' },
      { key: 'officerName', label: 'Officer' },
    ],
    rows,
  });
});

export const getOfficerActivityReport = asyncHandler(async (req, res) => {
  const { districtId, startDate, endDate, format = 'json' } = req.validated.query;
  const dateFilter = buildDateFilter(startDate, endDate);

  const where = {
    role: { name: 'CHECK_POST_OFFICER' },
    ...(req.user.role === 'DISTRICT_OFFICER'
      ? { districtId: req.user.districtId || '__NONE__' }
      : districtId
      ? { districtId }
      : {}),
  };

  const officers = await prisma.user.findMany({
    where,
    include: {
      district: { select: { name: true } },
      assignments: { where: { isActive: true }, select: { id: true } },
      _count: {
        select: {
          inspections: dateFilter ? { where: { inspectionDate: dateFilter } } : true,
          violationsReported: dateFilter ? { where: { occurredAt: dateFilter } } : true,
          incidentsReported: dateFilter ? { where: { occurredAt: dateFilter } } : true,
          evidenceUploaded: dateFilter ? { where: { uploadTimestamp: dateFilter } } : true,
          documentsVerified: dateFilter ? { where: { verifiedAt: dateFilter } } : true,
        },
      },
    },
    orderBy: { fullName: 'asc' },
  });

  const rows = officers.map((o) => ({
    username: o.username,
    fullName: o.fullName,
    badgeNumber: o.badgeNumber || 'N/A',
    districtName: o.district?.name || 'Unassigned',
    isActive: o.isActive,
    activeAssignments: o.assignments.length,
    inspectionsConducted: o._count.inspections,
    violationsReported: o._count.violationsReported,
    incidentsReported: o._count.incidentsReported,
    evidenceUploaded: o._count.evidenceUploaded,
    documentsVerified: o._count.documentsVerified,
  }));

  return deliverReport({
    res,
    req,
    reportName: 'officer-activity-report',
    format,
    meta: { districtId, startDate, endDate },
    headers: [
      { key: 'username', label: 'Username' },
      { key: 'fullName', label: 'Officer Name' },
      { key: 'badgeNumber', label: 'Badge Number' },
      { key: 'districtName', label: 'District' },
      { key: 'isActive', label: 'Active Account' },
      { key: 'activeAssignments', label: 'Active Check Posts' },
      { key: 'inspectionsConducted', label: 'Inspections' },
      { key: 'violationsReported', label: 'Violations' },
      { key: 'incidentsReported', label: 'Incidents' },
      { key: 'evidenceUploaded', label: 'Evidence Uploaded' },
      { key: 'documentsVerified', label: 'Documents Verified' },
    ],
    rows,
  });
});
