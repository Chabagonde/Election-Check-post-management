import prisma from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { ROLES } from '../utils/constants.js';

/**
 * Returns the list of check post IDs a user is authorized to access.
 * - SENIOR_ADMIN: null (meaning unrestricted across all check posts)
 * - DISTRICT_OFFICER: all check posts in their assigned districtId
 * - CHECK_POST_OFFICER: check posts where they currently have an active assignment
 */
export const getAuthorizedCheckPostIds = async (user) => {
  if (user.role === ROLES.SENIOR_ADMIN) {
    return null;
  }

  if (user.role === ROLES.DISTRICT_OFFICER) {
    if (!user.districtId) return [];
    const checkPosts = await prisma.checkPost.findMany({
      where: { districtId: user.districtId },
      select: { id: true },
    });
    return checkPosts.map((cp) => cp.id);
  }

  // CHECK_POST_OFFICER
  return Array.isArray(user.assignedCheckPostIds) ? user.assignedCheckPostIds : [];
};

/**
 * Ensures the requesting user is authorized to access a specific check post ID.
 */
export const assertCheckPostAccess = async (user, checkPostId) => {
  if (user.role === ROLES.SENIOR_ADMIN) {
    const exists = await prisma.checkPost.findUnique({ where: { id: checkPostId } });
    if (!exists) throw new AppError('Check post not found.', 404);
    return exists;
  }

  const checkPost = await prisma.checkPost.findUnique({ where: { id: checkPostId } });
  if (!checkPost) {
    throw new AppError('Check post not found.', 404);
  }

  if (user.role === ROLES.DISTRICT_OFFICER) {
    if (!user.districtId || checkPost.districtId !== user.districtId) {
      throw new AppError('Access denied. Check post is outside your assigned district.', 403);
    }
    return checkPost;
  }

  // CHECK_POST_OFFICER
  if (!user.assignedCheckPostIds?.includes(checkPostId)) {
    throw new AppError('Access denied. You are not actively assigned to this check post.', 403);
  }
  return checkPost;
};

/**
 * Builds a Prisma where clause fragment restricting records that have `checkPostId`.
 */
export const buildCheckPostScopeWhere = async (user) => {
  const authorizedIds = await getAuthorizedCheckPostIds(user);
  if (authorizedIds === null) return {};
  return { checkPostId: { in: authorizedIds } };
};

/**
 * Builds a Prisma where clause restricting CheckPost records directly.
 */
export const buildDirectCheckPostScope = (user) => {
  if (user.role === ROLES.SENIOR_ADMIN) return {};
  if (user.role === ROLES.DISTRICT_OFFICER) {
    return { districtId: user.districtId || '__NONE__' };
  }
  return { id: { in: user.assignedCheckPostIds || [] } };
};

/**
 * Ensures the user has access to a given inspection and returns it with checkPost relation.
 */
export const assertInspectionAccess = async (user, inspectionId) => {
  const inspection = await prisma.inspection.findUnique({
    where: { id: inspectionId },
    include: {
      checkPost: { include: { district: true } },
      vehicle: true,
    },
  });
  if (!inspection) {
    throw new AppError('Inspection not found.', 404);
  }
  await assertCheckPostAccess(user, inspection.checkPostId);
  return inspection;
};

/**
 * Checks district access for DISTRICT_OFFICER and SENIOR_ADMIN.
 */
export const assertDistrictAccess = (user, districtId) => {
  if (user.role === ROLES.SENIOR_ADMIN) return;
  if (user.role === ROLES.DISTRICT_OFFICER && user.districtId === districtId) return;
  throw new AppError('Access denied. District is outside your authorized scope.', 403);
};
