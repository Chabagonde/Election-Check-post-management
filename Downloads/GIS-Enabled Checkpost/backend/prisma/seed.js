import prisma from '../src/config/database.js';
import { hashPassword } from '../src/services/authService.js';

/**
 * LOCAL DEVELOPMENT ONLY — Clean baseline seed with easy-to-remember demo accounts.
 *
 * Populates only:
 *   - Required RBAC roles (SENIOR_ADMIN, DISTRICT_OFFICER, CHECK_POST_OFFICER)
 *   - One minimal district configuration record (GEN — Central Demo District)
 *   - Local demo accounts hashed with the existing bcrypt helper:
 *       * Senior Officer:     senior_officer / senior@checkpost.gov.in   / password123 (SENIOR_ADMIN)
 *       * Check Post Officer: checkpost_officer / officer@checkpost.gov.in / password123 (CHECK_POST_OFFICER)
 *       * Admin:              admin_demo / admin@checkpost.gov.in        / admin123    (SENIOR_ADMIN)
 *       * District Officer:   district_demo / district.demo@local.invalid / password123 (DISTRICT_OFFICER)
 *       * Field Officer:      officer_demo / officer.demo@local.invalid  / password123 (CHECK_POST_OFFICER)
 *
 * Leaves all operational/application tables untouched (empty on a fresh database).
 * Override defaults via SEED_ADMIN_PASSWORD, SEED_SENIOR_PASSWORD, SEED_DISTRICT_PASSWORD, SEED_OFFICER_PASSWORD.
 */
const DEMO_PASSWORDS = {
  admin: process.env.SEED_ADMIN_PASSWORD || 'admin123',
  senior: process.env.SEED_SENIOR_PASSWORD || 'password123',
  district: process.env.SEED_DISTRICT_PASSWORD || 'password123',
  officer: process.env.SEED_OFFICER_PASSWORD || 'password123',
};

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed demo accounts in production environment.');
  }

  console.log('[SEED] Initializing local development baseline accounts...');

  // 1. Required Roles
  const roleDefs = [
    {
      name: 'SENIOR_ADMIN',
      description: 'Centralized system administrator / senior officer with full oversight and audit log access.',
    },
    {
      name: 'DISTRICT_OFFICER',
      description:
        'Monitors check posts, inspections, violations, incidents, and reports within an assigned district.',
    },
    {
      name: 'CHECK_POST_OFFICER',
      description:
        'Conducts field vehicle inspections, verifies documents, records cash/goods, and uploads evidence at assigned check posts.',
    },
  ];

  const roles = {};
  for (const r of roleDefs) {
    roles[r.name] = await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: r,
    });
  }

  // 2. Minimal District Configuration (Shivamogga District Police)
  const defaultDistrict = await prisma.district.upsert({
    where: { code: 'GEN' },
    update: { name: 'Shivamogga District', stateName: 'Karnataka' },
    create: {
      code: 'GEN',
      name: 'Shivamogga District',
      stateName: 'Karnataka',
      isActive: true,
    },
  });

  // 2b. Six Official Shivamogga District Check Posts (exact 2-letter codes for Module 2 ref numbers)
  const checkPostDefs = [
    {
      checkPostCode: 'BH',
      name: 'Bhadravati Highway',
      locationDescription: 'Bhadravati Highway approach check post, Shivamogga District.',
      latitude: 13.8401,
      longitude: 75.7042,
    },
    {
      checkPostCode: 'SG',
      name: 'Sagar Road',
      locationDescription: 'Sagar Road check post, Shivamogga District.',
      latitude: 13.9612,
      longitude: 75.5418,
    },
    {
      checkPostCode: 'TB',
      name: 'Thirthahalli Border',
      locationDescription: 'Thirthahalli Border check post, Shivamogga District.',
      latitude: 13.6895,
      longitude: 75.2451,
    },
    {
      checkPostCode: 'CB',
      name: 'Shivamogga City Bypass',
      locationDescription: 'Shivamogga City Bypass check post.',
      latitude: 13.9299,
      longitude: 75.5681,
    },
    {
      checkPostCode: 'HC',
      name: 'Honnali Cross',
      locationDescription: 'Honnali Cross check post, Shivamogga District.',
      latitude: 14.2361,
      longitude: 75.6475,
    },
    {
      checkPostCode: 'SR',
      name: 'Shikaripura Road',
      locationDescription: 'Shikaripura Road check post, Shivamogga District.',
      latitude: 14.2698,
      longitude: 75.3592,
    },
  ];

  const checkPosts = [];
  for (const cp of checkPostDefs) {
    const saved = await prisma.checkPost.upsert({
      where: { checkPostCode: cp.checkPostCode },
      update: { name: cp.name, locationDescription: cp.locationDescription, operationalStatus: 'ACTIVE' },
      create: {
        ...cp,
        districtId: defaultDistrict.id,
        operationalStatus: 'ACTIVE',
        isSimulated: false,
      },
    });
    checkPosts.push(saved);
  }

  // 3. Demo Accounts (hashed with existing src/services/authService.js bcrypt helper)
  const [adminHash, seniorHash, districtHash, officerHash] = await Promise.all([
    hashPassword(DEMO_PASSWORDS.admin),
    hashPassword(DEMO_PASSWORDS.senior),
    hashPassword(DEMO_PASSWORDS.district),
    hashPassword(DEMO_PASSWORDS.officer),
  ]);

  const accounts = [
    {
      username: 'senior_officer',
      email: 'senior@checkpost.gov.in',
      passwordHash: seniorHash,
      fullName: 'Senior Officer (Demo)',
      badgeNumber: 'SO-DEMO-01',
      roleId: roles.SENIOR_ADMIN.id,
      districtId: null,
    },
    {
      username: 'checkpost_officer',
      email: 'officer@checkpost.gov.in',
      passwordHash: officerHash,
      fullName: 'Check Post Officer (Demo)',
      badgeNumber: 'CPO-DEMO-02',
      roleId: roles.CHECK_POST_OFFICER.id,
      districtId: defaultDistrict.id,
    },
    {
      username: 'admin_demo',
      email: 'admin@checkpost.gov.in',
      passwordHash: adminHash,
      fullName: 'Senior Administrator (Local Demo)',
      badgeNumber: 'ADM-DEMO-01',
      roleId: roles.SENIOR_ADMIN.id,
      districtId: null,
    },
    {
      username: 'district_demo',
      email: 'district.demo@local.invalid',
      passwordHash: districtHash,
      fullName: 'District Officer (Local Demo)',
      badgeNumber: 'DO-DEMO-01',
      roleId: roles.DISTRICT_OFFICER.id,
      districtId: defaultDistrict.id,
    },
    {
      username: 'officer_demo',
      email: 'officer.demo@local.invalid',
      passwordHash: officerHash,
      fullName: 'Check Post Officer Backup (Local Demo)',
      badgeNumber: 'CPO-DEMO-01',
      roleId: roles.CHECK_POST_OFFICER.id,
      districtId: defaultDistrict.id,
    },
  ];

  for (const acc of accounts) {
    await prisma.user.upsert({
      where: { username: acc.username },
      update: {
        email: acc.email,
        passwordHash: acc.passwordHash,
        fullName: acc.fullName,
        roleId: acc.roleId,
        districtId: acc.districtId,
        isActive: true,
        tokenVersion: 0,
      },
      create: {
        username: acc.username,
        email: acc.email,
        passwordHash: acc.passwordHash,
        fullName: acc.fullName,
        badgeNumber: acc.badgeNumber,
        phone: null,
        roleId: acc.roleId,
        districtId: acc.districtId,
        isActive: true,
      },
    });
  }

  // 4. Assign Check Post Officers to all 6 Shivamogga District Check Posts
  const officerUsers = await prisma.user.findMany({
    where: { username: { in: ['checkpost_officer', 'officer_demo'] } },
  });
  const adminUser = await prisma.user.findUnique({ where: { username: 'admin_demo' } });
  for (const officer of officerUsers) {
    for (const cp of checkPosts) {
      const existingAssignment = await prisma.officerAssignment.findFirst({
        where: { checkPostId: cp.id, officerId: officer.id, isActive: true },
      });
      if (!existingAssignment) {
        await prisma.officerAssignment.create({
          data: {
            checkPostId: cp.id,
            officerId: officer.id,
            assignedById: adminUser?.id || null,
            shiftLabel: 'GENERAL',
            isActive: true,
            remarks: 'Shivamogga District Police check post assignment',
          },
        });
      }
    }
  }

  console.log('[SEED] Baseline demo accounts and 6 check posts ready:');
  console.log('  - Senior Officer:     senior_officer / senior@checkpost.gov.in   (SENIOR_ADMIN)');
  console.log('  - Check Post Officer: checkpost_officer / officer@checkpost.gov.in (CHECK_POST_OFFICER)');
  console.log('  - Admin:              admin_demo / admin@checkpost.gov.in        (SENIOR_ADMIN)');
  console.log('  - District Officer:   district_demo / district.demo@local.invalid (DISTRICT_OFFICER)');
  console.log('  - Backup Officer:     officer_demo / officer.demo@local.invalid  (CHECK_POST_OFFICER)');
}

main()
  .catch((err) => {
    console.error('[SEED] Failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
