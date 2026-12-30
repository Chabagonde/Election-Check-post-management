import prisma from '../config/database.js';
import { getAuthorizedCheckPostIds } from '../services/accessService.js';
import { getMonitoringSnapshot } from '../services/monitoringService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getDashboardSummary = asyncHandler(async (req, res) => {
  const authorizedIds = await getAuthorizedCheckPostIds(req.user);
  const cpScope = authorizedIds === null ? {} : { checkPostId: { in: authorizedIds } };
  const directCpScope = authorizedIds === null ? {} : { id: { in: authorizedIds } };

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const now = new Date();
  const twelveMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));

  const [
    totalCheckPosts,
    activeCheckPosts,
    totalInspections,
    todaysInspections,
    totalViolations,
    pendingIncidents,
    resolvedIncidents,
    pendingDocumentVerifications,
    checkPostsWithStats,
    districts,
    recentInspections,
    recentViolations,
    recentIncidents,
    monthlyRawInspections,
    simulatedCount,
    documentIssuesCount,
    cashInspectionsCount,
    goodsInspectionsCount,
    completedInspections,
    pendingInspections,
    allInspectionsForTypeStats,
    geoEvidence,
  ] = await Promise.all([
    prisma.checkPost.count({ where: directCpScope }),
    prisma.checkPost.count({ where: { ...directCpScope, operationalStatus: 'ACTIVE' } }),
    prisma.inspection.count({ where: cpScope }),
    prisma.inspection.count({
      where: { ...cpScope, inspectionDate: { gte: startOfToday } },
    }),
    prisma.violation.count({ where: cpScope }),
    prisma.incident.count({
      where: { ...cpScope, status: { in: ['REPORTED', 'UNDER_REVIEW'] } },
    }),
    prisma.incident.count({
      where: { ...cpScope, status: { in: ['RESOLVED', 'CLOSED'] } },
    }),
    prisma.documentVerification.count({
      where: {
        status: 'PENDING',
        ...(authorizedIds === null
          ? {}
          : { inspection: { checkPostId: { in: authorizedIds } } }),
      },
    }),
    prisma.checkPost.findMany({
      where: directCpScope,
      select: {
        id: true,
        checkPostCode: true,
        name: true,
        districtId: true,
        operationalStatus: true,
        latitude: true,
        longitude: true,
        _count: {
          select: {
            inspections: true,
            violations: true,
            incidents: true,
            assignments: { where: { isActive: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.district.findMany({
      where:
        authorizedIds === null
          ? {}
          : { checkPosts: { some: { id: { in: authorizedIds } } } },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    }),
    prisma.inspection.findMany({
      where: cpScope,
      select: {
        id: true,
        referenceNumber: true,
        inspectionDate: true,
        inspectionStatus: true,
        violationStatus: true,
        isSimulated: true,
        checkPost: { select: { checkPostCode: true, name: true } },
        vehicle: { select: { registrationNumber: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.violation.findMany({
      where: cpScope,
      select: {
        id: true,
        referenceNumber: true,
        category: true,
        severity: true,
        status: true,
        vehicleRegistration: true,
        checkPost: { select: { checkPostCode: true, name: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.incident.findMany({
      where: cpScope,
      select: {
        id: true,
        referenceNumber: true,
        title: true,
        severity: true,
        status: true,
        checkPost: { select: { checkPostCode: true, name: true } },
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.inspection.findMany({
      where: { ...cpScope, inspectionDate: { gte: twelveMonthsAgo } },
      select: { inspectionDate: true, violationStatus: true },
    }),
    prisma.inspection.count({ where: { ...cpScope, isSimulated: true } }),
    prisma.documentVerification.count({
      where: {
        status: { in: ['EXPIRED', 'MISSING', 'INCONSISTENT', 'REJECTED'] },
        ...(authorizedIds === null
          ? {}
          : { inspection: { checkPostId: { in: authorizedIds } } }),
      },
    }),
    prisma.cashInspection.count({
      where: authorizedIds === null ? {} : { inspection: { checkPostId: { in: authorizedIds } } },
    }),
    prisma.goodsInspection.count({
      where: authorizedIds === null ? {} : { inspection: { checkPostId: { in: authorizedIds } } },
    }),
    prisma.inspection.count({
      where: { ...cpScope, inspectionStatus: 'COMPLETED' },
    }),
    prisma.inspection.count({
      where: { ...cpScope, inspectionStatus: { in: ['OPEN', 'IN_PROGRESS'] } },
    }),
    prisma.inspection.findMany({
      where: cpScope,
      select: { vehicle: { select: { vehicleType: true } } },
    }),
    prisma.evidence.findMany({
      where: { ...cpScope, isDeleted: false },
      select: {
        id: true,
        referenceNumber: true,
        description: true,
        submittedLatitude: true,
        submittedLongitude: true,
        uploadTimestamp: true,
        checkPost: { select: { checkPostCode: true, name: true, latitude: true, longitude: true } },
        inspection: { select: { referenceNumber: true } },
      },
      orderBy: { uploadTimestamp: 'desc' },
      take: 30,
    }),
  ]);

  const vtCounts = {
    TWO_WHEELER: 0,
    FOUR_WHEELER: 0,
    SIX_WHEELER: 0,
    EIGHT_WHEELER: 0,
    TEN_WHEELER: 0,
  };
  for (const row of allInspectionsForTypeStats) {
    const t = row.vehicle?.vehicleType;
    if (t === 'TWO_WHEELER') vtCounts.TWO_WHEELER += 1;
    else if (t === 'FOUR_WHEELER' || t === 'CAR' || t === 'SUV' || t === 'VAN') vtCounts.FOUR_WHEELER += 1;
    else if (t === 'SIX_WHEELER' || t === 'BUS' || t === 'TRUCK') vtCounts.SIX_WHEELER += 1;
    else if (t === 'EIGHT_WHEELER') vtCounts.EIGHT_WHEELER += 1;
    else if (t === 'TEN_WHEELER') vtCounts.TEN_WHEELER += 1;
  }

  const vehicleTypeStatistics = [
    { key: 'TWO_WHEELER', label: 'Two-Wheeler', code: '2W', count: vtCounts.TWO_WHEELER },
    { key: 'FOUR_WHEELER', label: 'Four-Wheeler', code: '4W', count: vtCounts.FOUR_WHEELER },
    { key: 'SIX_WHEELER', label: 'Six-Wheeler', code: '6W', count: vtCounts.SIX_WHEELER },
    { key: 'EIGHT_WHEELER', label: 'Eight-Wheeler', code: '8W', count: vtCounts.EIGHT_WHEELER },
    { key: 'TEN_WHEELER', label: 'Ten-Wheeler', code: 'TW', count: vtCounts.TEN_WHEELER },
  ];

  // District-wise aggregation
  const districtMap = new Map();
  for (const d of districts) {
    districtMap.set(d.id, {
      districtId: d.id,
      districtCode: d.code,
      districtName: d.name,
      totalCheckPosts: 0,
      activeCheckPosts: 0,
      inspections: 0,
      violations: 0,
      incidents: 0,
    });
  }

  for (const cp of checkPostsWithStats) {
    const entry = districtMap.get(cp.districtId);
    if (!entry) continue;
    entry.totalCheckPosts += 1;
    if (cp.operationalStatus === 'ACTIVE') entry.activeCheckPosts += 1;
    entry.inspections += cp._count.inspections;
    entry.violations += cp._count.violations;
    entry.incidents += cp._count.incidents;
  }

  // Monthly inspection statistics (last 12 months)
  const monthBuckets = new Map();
  const baseDate = new Date();
  baseDate.setUTCDate(1);
  baseDate.setUTCHours(0, 0, 0, 0);
  for (let i = 11; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() - i, 1));
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    monthBuckets.set(key, { month: key, totalInspections: 0, flaggedInspections: 0 });
  }

  for (const insp of monthlyRawInspections) {
    const dt = new Date(insp.inspectionDate);
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    const bucket = monthBuckets.get(key);
    if (!bucket) continue;
    bucket.totalInspections += 1;
    if (insp.violationStatus === 'POTENTIAL' || insp.violationStatus === 'CONFIRMED') {
      bucket.flaggedInspections += 1;
    }
  }

  // Combined recent activities timeline
  const recentActivities = [
    ...recentInspections.map((i) => ({
      type: 'INSPECTION',
      reference: i.referenceNumber,
      summary: `Inspection ${i.referenceNumber} (${i.vehicle.registrationNumber}) at ${i.checkPost.name}`,
      status: i.inspectionStatus,
      isSimulated: i.isSimulated,
      timestamp: i.createdAt,
    })),
    ...recentViolations.map((v) => ({
      type: 'VIOLATION',
      reference: v.referenceNumber,
      summary: `Violation ${v.category} (${v.vehicleRegistration}) at ${v.checkPost.name}`,
      status: v.status,
      isSimulated: false,
      timestamp: v.createdAt,
    })),
    ...recentIncidents.map((inc) => ({
      type: 'INCIDENT',
      reference: inc.referenceNumber,
      summary: `Incident: ${inc.title} at ${inc.checkPost.name}`,
      status: inc.status,
      isSimulated: false,
      timestamp: inc.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 15);

  return sendSuccess(res, 'Dashboard summary calculated from live database', {
    dataSourceNotice:
      'All statistics are dynamically computed from SQLite. simulatedInspectionCount indicates seeded demo records.',
    totals: {
      totalCheckPosts,
      activeCheckPosts,
      totalInspections,
      todaysInspections,
      totalViolations,
      pendingIncidents,
      resolvedIncidents,
      pendingDocumentVerifications,
      documentIssuesCount,
      cashInspectionsCount,
      goodsInspectionsCount,
      cashAndGoodsCount: cashInspectionsCount + goodsInspectionsCount,
      completedInspections,
      pendingInspections,
      simulatedInspectionCount: simulatedCount,
    },
    vehicleTypeStatistics,
    geoEvidence,
    districtStatistics: Array.from(districtMap.values()),
    checkPostActivity: checkPostsWithStats.map((cp) => ({
      checkPostId: cp.id,
      checkPostCode: cp.checkPostCode,
      name: cp.name,
      districtId: cp.districtId,
      operationalStatus: cp.operationalStatus,
      latitude: cp.latitude,
      longitude: cp.longitude,
      activeOfficers: cp._count.assignments,
      inspections: cp._count.inspections,
      violations: cp._count.violations,
      incidents: cp._count.incidents,
    })),
    monthlyInspectionStatistics: Array.from(monthBuckets.values()),
    recentActivities,
  });
});

export const getMonitoringOverview = asyncHandler(async (req, res) => {
  const rawLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 50) : 15;
  const snapshot = await getMonitoringSnapshot(req.user, { limit });
  return sendSuccess(res, 'Real-time monitoring snapshot retrieved', snapshot);
});
