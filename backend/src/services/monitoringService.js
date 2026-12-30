import prisma from '../config/database.js';
import { getAuthorizedCheckPostIds } from './accessService.js';

/**
 * Provides database-backed monitoring snapshots suitable for periodic polling.
 * Designed as a clean service layer so a WebSocket/SSE publisher can reuse these
 * exact queries later without changing controller logic.
 */
export const getMonitoringSnapshot = async (user, { limit = 15 } = {}) => {
  const authorizedIds = await getAuthorizedCheckPostIds(user);
  const cpScope = authorizedIds === null ? {} : { checkPostId: { in: authorizedIds } };
  const directCpScope = authorizedIds === null ? {} : { id: { in: authorizedIds } };

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const [
    activeCheckPosts,
    recentInspections,
    todayInspectionCount,
    activeAssignments,
    pendingIncidents,
    recentViolations,
    checkPostsWithCounts,
    districts,
  ] = await Promise.all([
    prisma.checkPost.findMany({
      where: { ...directCpScope, operationalStatus: 'ACTIVE' },
      include: {
        district: { select: { id: true, code: true, name: true } },
        _count: {
          select: {
            assignments: { where: { isActive: true } },
            inspections: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.inspection.findMany({
      where: cpScope,
      include: {
        vehicle: { select: { registrationNumber: true, vehicleCategory: true, vehicleType: true } },
        checkPost: { select: { id: true, checkPostCode: true, name: true, districtId: true } },
        officer: { select: { id: true, fullName: true, badgeNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    prisma.inspection.count({
      where: {
        ...cpScope,
        inspectionDate: { gte: startOfToday },
      },
    }),
    prisma.officerAssignment.findMany({
      where: { ...cpScope, isActive: true },
      include: {
        officer: { select: { id: true, username: true, fullName: true, badgeNumber: true } },
        checkPost: { select: { id: true, checkPostCode: true, name: true, districtId: true } },
      },
      orderBy: { assignedAt: 'desc' },
      take: 50,
    }),
    prisma.incident.findMany({
      where: { ...cpScope, status: { in: ['REPORTED', 'UNDER_REVIEW'] } },
      include: {
        checkPost: { select: { id: true, checkPostCode: true, name: true, districtId: true } },
        reportedBy: { select: { id: true, fullName: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: limit,
    }),
    prisma.violation.findMany({
      where: cpScope,
      include: {
        checkPost: { select: { id: true, checkPostCode: true, name: true, districtId: true } },
        reportingOfficer: { select: { id: true, fullName: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: limit,
    }),
    prisma.checkPost.findMany({
      where: directCpScope,
      select: {
        id: true,
        checkPostCode: true,
        name: true,
        operationalStatus: true,
        isSimulated: true,
        districtId: true,
        district: { select: { id: true, code: true, name: true } },
        _count: {
          select: {
            inspections: true,
            violations: true,
            incidents: true,
            assignments: { where: { isActive: true } },
          },
        },
      },
    }),
    prisma.district.findMany({
      where:
        authorizedIds === null
          ? {}
          : { checkPosts: { some: { id: { in: authorizedIds } } } },
      select: { id: true, code: true, name: true },
    }),
  ]);

  const districtActivityMap = new Map();
  for (const d of districts) {
    districtActivityMap.set(d.id, {
      districtId: d.id,
      districtCode: d.code,
      districtName: d.name,
      totalCheckPosts: 0,
      activeCheckPosts: 0,
      activeOfficers: 0,
      totalInspections: 0,
      totalViolations: 0,
      totalIncidents: 0,
    });
  }

  for (const cp of checkPostsWithCounts) {
    const entry = districtActivityMap.get(cp.districtId);
    if (!entry) continue;
    entry.totalCheckPosts += 1;
    if (cp.operationalStatus === 'ACTIVE') entry.activeCheckPosts += 1;
    entry.activeOfficers += cp._count.assignments;
    entry.totalInspections += cp._count.inspections;
    entry.totalViolations += cp._count.violations;
    entry.totalIncidents += cp._count.incidents;
  }

  const simulatedInspectionCount = recentInspections.filter((i) => i.isSimulated).length;

  return {
    generatedAt: new Date().toISOString(),
    transportMode: 'HTTP_POLLING',
    dataSourceNotice:
      'All counts are queried live from SQLite. Records with isSimulated=true represent seeded demo records.',
    summary: {
      activeCheckPostCount: activeCheckPosts.length,
      activeOfficerAssignmentCount: activeAssignments.length,
      todayInspectionCount,
      pendingIncidentCount: pendingIncidents.length,
      recentViolationCount: recentViolations.length,
      recentSimulatedInspectionCount: simulatedInspectionCount,
    },
    activeCheckPosts,
    recentInspections,
    activeAssignments,
    pendingIncidents,
    recentViolations,
    checkPostActivity: checkPostsWithCounts,
    districtActivity: Array.from(districtActivityMap.values()),
  };
};
