import request from 'supertest';
import app from '../src/app.js';
import prisma, { disconnectDatabase } from '../src/config/database.js';

// Minimal valid 1x1 PNG buffer (passes magic-byte inspection)
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

const state = {
  adminToken: '',
  doNorthToken: '',
  officerN1Token: '',
  officerS1Token: '',
  northDistrictId: '',
  southDistrictId: '',
  createdCheckPostId: '',
  createdAssignmentId: '',
  officerN1Id: '',
  createdVehicleId: '',
  createdInspectionId: '',
  createdDriverId: '',
  createdDocumentId: '',
  createdCashId: '',
  createdGoodsId: '',
  createdEvidenceId: '',
  createdViolationId: '',
  createdIncidentId: '',
  notificationId: '',
};

const loginAs = async (username, password) => {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ username, password });
  return res;
};

beforeAll(async () => {
  const [adminRes, doRes, offN1Res, offS1Res] = await Promise.all([
    loginAs('admin_central', 'Admin@1234'),
    loginAs('do_north', 'District@1234'),
    loginAs('officer_n1', 'Officer@1234'),
    loginAs('officer_s1', 'Officer@1234'),
  ]);

  expect(adminRes.status).toBe(200);
  expect(doRes.status).toBe(200);
  expect(offN1Res.status).toBe(200);
  expect(offS1Res.status).toBe(200);

  state.adminToken = adminRes.body.data.accessToken;
  state.doNorthToken = doRes.body.data.accessToken;
  state.officerN1Token = offN1Res.body.data.accessToken;
  state.officerS1Token = offS1Res.body.data.accessToken;
  state.officerN1Id = offN1Res.body.data.user.id;

  const north = await prisma.district.findUnique({ where: { code: 'NTH' } });
  const south = await prisma.district.findUnique({ where: { code: 'STH' } });
  state.northDistrictId = north.id;
  state.southDistrictId = south.id;
});

afterAll(async () => {
  // Clean up test-created records so dev.db stays clean after test runs
  if (state.createdEvidenceId) {
    await prisma.evidence.deleteMany({ where: { id: state.createdEvidenceId } });
  }
  if (state.createdViolationId) {
    await prisma.violation.deleteMany({ where: { id: state.createdViolationId } });
  }
  if (state.createdIncidentId) {
    await prisma.incident.deleteMany({ where: { id: state.createdIncidentId } });
  }
  if (state.createdCashId) {
    await prisma.cashInspection.deleteMany({ where: { id: state.createdCashId } });
  }
  if (state.createdGoodsId) {
    await prisma.goodsInspection.deleteMany({ where: { id: state.createdGoodsId } });
  }
  if (state.createdDocumentId) {
    await prisma.documentVerification.deleteMany({ where: { id: state.createdDocumentId } });
  }
  if (state.createdInspectionId) {
    await prisma.passenger.deleteMany({ where: { inspectionId: state.createdInspectionId } });
    await prisma.inspection.deleteMany({ where: { id: state.createdInspectionId } });
  }
  if (state.createdDriverId) {
    await prisma.driver.deleteMany({ where: { id: state.createdDriverId } });
  }
  if (state.createdVehicleId) {
    await prisma.vehicle.deleteMany({ where: { id: state.createdVehicleId } });
  }
  if (state.createdAssignmentId) {
    await prisma.officerAssignment.deleteMany({ where: { id: state.createdAssignmentId } });
  }
  if (state.createdCheckPostId) {
    await prisma.checkPost.deleteMany({ where: { id: state.createdCheckPostId } });
  }
  await disconnectDatabase();
});

describe('Health & Auth', () => {
  test('GET /health returns 200 UP', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('UP');
    expect(res.headers['x-request-id']).toBeDefined();
  });

  test('POST /api/v1/auth/login rejects invalid credentials', async () => {
    const res = await loginAs('admin_central', 'WrongPass@99');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('GET /api/v1/auth/me requires Bearer token', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('GET /api/v1/auth/me returns sanitized current user', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${state.officerN1Token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.user.username).toBe('officer_n1');
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });
});

describe('Role-Based Authorization', () => {
  test('CHECK_POST_OFFICER cannot access audit logs', async () => {
    const res = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${state.officerN1Token}`);
    expect(res.status).toBe(403);
  });

  test('DISTRICT_OFFICER cannot create check posts', async () => {
    const res = await request(app)
      .post('/api/v1/checkposts')
      .set('Authorization', `Bearer ${state.doNorthToken}`)
      .send({
        name: 'Unauthorized CP',
        districtId: state.northDistrictId,
        locationDescription: 'Should be forbidden',
        latitude: 19.2,
        longitude: 73.1,
      });
    expect(res.status).toBe(403);
  });

  test('CHECK_POST_OFFICER cannot access reports', async () => {
    const res = await request(app)
      .get('/api/v1/reports/districts')
      .set('Authorization', `Bearer ${state.officerN1Token}`);
    expect(res.status).toBe(403);
  });
});

describe('Check Posts & Officer Assignment', () => {
  test('SENIOR_ADMIN creates check post', async () => {
    const res = await request(app)
      .post('/api/v1/checkposts')
      .set('Authorization', `Bearer ${state.adminToken}`)
      .send({
        name: 'Jest Test Barrier (Demo)',
        districtId: state.northDistrictId,
        locationDescription: 'Automated test road junction',
        latitude: 19.25,
        longitude: 73.15,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.checkPost.checkPostCode).toMatch(/^CP-NTH-/);
    state.createdCheckPostId = res.body.data.checkPost.id;
  });

  test('SENIOR_ADMIN assigns officer_n1 to new check post', async () => {
    const res = await request(app)
      .post(`/api/v1/checkposts/${state.createdCheckPostId}/officers`)
      .set('Authorization', `Bearer ${state.adminToken}`)
      .send({
        officerId: state.officerN1Id,
        shiftLabel: 'NIGHT',
        remarks: 'Test assignment',
      });
    expect(res.status).toBe(201);
    state.createdAssignmentId = res.body.data.assignment.id;
  });

  test('DISTRICT_OFFICER (North) cannot read South check posts', async () => {
    const southCp = await prisma.checkPost.findFirst({
      where: { districtId: state.southDistrictId },
    });
    const res = await request(app)
      .get(`/api/v1/checkposts/${southCp.id}`)
      .set('Authorization', `Bearer ${state.doNorthToken}`);
    expect(res.status).toBe(403);
  });
});

describe('Vehicles, Inspections, Drivers & Passengers', () => {
  test('Register vehicle', async () => {
    const res = await request(app)
      .post('/api/v1/vehicles')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        registrationNumber: 'TS 99 ZZ 4321',
        vehicleCategory: 'COMMERCIAL',
        vehicleType: 'VAN',
        color: 'Silver',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.vehicle.registrationNumber).toBe('TS99ZZ4321');
    state.createdVehicleId = res.body.data.vehicle.id;
  });

  test('Create inspection at assigned check post', async () => {
    const res = await request(app)
      .post('/api/v1/inspections')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        vehicleId: state.createdVehicleId,
        checkPostId: state.createdCheckPostId,
        passengerCount: 1,
        remarks: 'Test vehicle inspection',
      });
    expect(res.status).toBe(201);
    expect(res.body.data.inspection.referenceNumber).toMatch(/^INSP-/);
    state.createdInspectionId = res.body.data.inspection.id;
  });

  test('South officer cannot create inspection at North check post', async () => {
    const res = await request(app)
      .post('/api/v1/inspections')
      .set('Authorization', `Bearer ${state.officerS1Token}`)
      .send({
        vehicleId: state.createdVehicleId,
        checkPostId: state.createdCheckPostId,
      });
    expect(res.status).toBe(403);
  });

  test('Add driver and passenger to inspection', async () => {
    const drvRes = await request(app)
      .post('/api/v1/drivers')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        inspectionId: state.createdInspectionId,
        fullName: 'Test Driver Name',
        drivingLicenceRef: 'DL-TEST-999',
      });
    expect(drvRes.status).toBe(201);
    state.createdDriverId = drvRes.body.data.driver.id;

    const passRes = await request(app)
      .post('/api/v1/drivers/passengers')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        inspectionId: state.createdInspectionId,
        fullName: 'Test Passenger',
        roleLabel: 'HELPER',
      });
    expect(passRes.status).toBe(201);
  });
});

describe('Documents, Cash/Goods & Evidence', () => {
  test('Submit and verify document with external disclaimer', async () => {
    const subRes = await request(app)
      .post('/api/v1/documents')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .field('inspectionId', state.createdInspectionId)
      .field('category', 'DRIVING_LICENCE')
      .field('documentNumberRef', 'DL-TEST-999')
      .attach('file', VALID_PNG_BUFFER, { filename: 'dl.png', contentType: 'image/png' });

    expect(subRes.status).toBe(201);
    expect(subRes.body.data.document.externalVerificationNote).toMatch(/not automatically authenticated/i);
    state.createdDocumentId = subRes.body.data.document.id;

    const verRes = await request(app)
      .patch(`/api/v1/documents/${state.createdDocumentId}/verify`)
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({ status: 'VERIFIED', verificationRemarks: 'Reviewed visually in test' });
    expect(verRes.status).toBe(200);
    expect(verRes.body.data.document.status).toBe('VERIFIED');
  });

  test('Cash inspection automatically computes discrepancy', async () => {
    const res = await request(app)
      .post('/api/v1/cash-goods/cash')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        inspectionId: state.createdInspectionId,
        declaredAmount: 10000,
        inspectedAmount: 25000,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.cashInspection.discrepancyAmount).toBe(15000);
    expect(res.body.data.cashInspection.hasDiscrepancy).toBe(true);
    expect(res.body.data.cashInspection.reviewStatus).toBe('FLAGGED_FOR_REVIEW');
    state.createdCashId = res.body.data.cashInspection.id;
  });

  test('Goods inspection creation', async () => {
    const res = await request(app)
      .post('/api/v1/cash-goods/goods')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        inspectionId: state.createdInspectionId,
        goodsDescription: 'Test printed flyers',
        quantity: 10,
        unit: 'BUNDLES',
        estimatedValue: 5000,
      });
    expect(res.status).toBe(201);
    state.createdGoodsId = res.body.data.goodsInspection.id;
  });

  test('Evidence rejects spoofed non-image bytes', async () => {
    const fakeBuffer = Buffer.from('not-a-real-png-script-payload');
    const res = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .field('inspectionId', state.createdInspectionId)
      .attach('file', fakeBuffer, { filename: 'evil.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
  });

  test('Evidence upload, authorized download, and admin retention delete', async () => {
    const upRes = await request(app)
      .post('/api/v1/evidence')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .field('inspectionId', state.createdInspectionId)
      .field('latitude', '19.2501')
      .field('longitude', '73.1502')
      .field('description', 'Test photo evidence')
      .attach('file', VALID_PNG_BUFFER, { filename: 'evidence.png', contentType: 'image/png' });

    expect(upRes.status).toBe(201);
    expect(upRes.body.data.evidence.referenceNumber).toMatch(/^EVD-/);
    expect(upRes.body.data.evidence.metadataTrustLabel).toBe('CLIENT_SUBMITTED_UNVERIFIED');
    state.createdEvidenceId = upRes.body.data.evidence.id;

    // Authorized download succeeds
    const dlRes = await request(app)
      .get(`/api/v1/evidence/${state.createdEvidenceId}/file`)
      .set('Authorization', `Bearer ${state.officerN1Token}`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');

    // Unauthorized officer download blocked
    const denyRes = await request(app)
      .get(`/api/v1/evidence/${state.createdEvidenceId}/file`)
      .set('Authorization', `Bearer ${state.officerS1Token}`);
    expect(denyRes.status).toBe(403);

    // Retention delete blocked for non-admin
    const denyDel = await request(app)
      .delete(`/api/v1/evidence/${state.createdEvidenceId}`)
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({ deletionReason: 'Attempting unauthorized deletion' });
    expect(denyDel.status).toBe(403);

    // Retention delete allowed for SENIOR_ADMIN
    const okDel = await request(app)
      .delete(`/api/v1/evidence/${state.createdEvidenceId}`)
      .set('Authorization', `Bearer ${state.adminToken}`)
      .send({ deletionReason: 'Automated test retention cleanup verified' });
    expect(okDel.status).toBe(200);
    expect(okDel.body.data.evidence.isDeleted).toBe(true);
  });
});

describe('Violations & Incidents', () => {
  test('Create violation and update status', async () => {
    const createRes = await request(app)
      .post('/api/v1/violations')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        category: 'UNDECLARED_CASH',
        description: 'Automated test violation report',
        inspectionId: state.createdInspectionId,
        severity: 'HIGH',
      });
    expect(createRes.status).toBe(201);
    state.createdViolationId = createRes.body.data.violation.id;

    const patchRes = await request(app)
      .patch(`/api/v1/violations/${state.createdViolationId}`)
      .set('Authorization', `Bearer ${state.doNorthToken}`)
      .send({ status: 'CONFIRMED', resolutionRemarks: 'Reviewed in test' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.violation.status).toBe('CONFIRMED');
  });

  test('Create incident, assign, and resolve', async () => {
    const createRes = await request(app)
      .post('/api/v1/incidents')
      .set('Authorization', `Bearer ${state.officerN1Token}`)
      .send({
        title: 'Test barrier incident',
        description: 'Incident generated by automated test suite',
        severity: 'LOW',
        checkPostId: state.createdCheckPostId,
        inspectionId: state.createdInspectionId,
      });
    expect(createRes.status).toBe(201);
    state.createdIncidentId = createRes.body.data.incident.id;

    const resolveRes = await request(app)
      .patch(`/api/v1/incidents/${state.createdIncidentId}/status`)
      .set('Authorization', `Bearer ${state.doNorthToken}`)
      .send({ status: 'RESOLVED', resolutionRemarks: 'Resolved during test' });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.incident.status).toBe('RESOLVED');
  });
});

describe('Dashboard, Reports, Notifications, Audit & Logout', () => {
  test('Dashboard summary returns DB-computed statistics', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${state.adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.totals.totalCheckPosts).toBeGreaterThanOrEqual(3);
    expect(res.body.data.monthlyInspectionStatistics).toHaveLength(12);
  });

  test('Monitoring endpoint returns HTTP polling snapshot', async () => {
    const res = await request(app)
      .get('/api/v1/dashboard/monitoring')
      .set('Authorization', `Bearer ${state.doNorthToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.transportMode).toBe('HTTP_POLLING');
  });

  test('Reports support JSON and CSV export', async () => {
    const jsonRes = await request(app)
      .get('/api/v1/reports/districts')
      .set('Authorization', `Bearer ${state.adminToken}`);
    expect(jsonRes.status).toBe(200);
    expect(Array.isArray(jsonRes.body.data.rows)).toBe(true);

    const csvRes = await request(app)
      .get('/api/v1/reports/inspections?format=csv')
      .set('Authorization', `Bearer ${state.adminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toMatch(/text\/csv/);
    expect(csvRes.text).toContain('Inspection Ref,Vehicle Reg');
  });

  test('Notifications list and mark read', async () => {
    const listRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${state.doNorthToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.notifications.length).toBeGreaterThan(0);
    const id = listRes.body.data.notifications[0].id;

    const readRes = await request(app)
      .patch(`/api/v1/notifications/${id}/read`)
      .set('Authorization', `Bearer ${state.doNorthToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.notification.isRead).toBe(true);
  });

  test('Audit logs are accessible only to SENIOR_ADMIN and are read-only', async () => {
    const res = await request(app)
      .get('/api/v1/audit-logs?limit=10')
      .set('Authorization', `Bearer ${state.adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.auditLogs.length).toBeGreaterThan(0);

    const delRes = await request(app)
      .delete(`/api/v1/audit-logs/${res.body.data.auditLogs[0].id}`)
      .set('Authorization', `Bearer ${state.adminToken}`);
    expect(delRes.status).toBe(404);
  });

  test('Logout invalidates JWT token immediately', async () => {
    const tempLogin = await loginAs('officer_s1', 'Officer@1234');
    const tempToken = tempLogin.body.data.accessToken;

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${tempToken}`);
    expect(logoutRes.status).toBe(200);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${tempToken}`);
    expect(meRes.status).toBe(401);
  });
});
