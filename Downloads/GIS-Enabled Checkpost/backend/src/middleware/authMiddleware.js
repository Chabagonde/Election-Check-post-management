import prisma from '../config/database.js';
import { verifyAccessToken } from '../services/authService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please provide a valid Bearer token.', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token is missing.', 401);
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new AppError('Authentication token has expired.', 401);
    }
    throw new AppError('Invalid authentication token.', 401);
  }

  if (!decoded?.sub || !decoded?.jti) {
    throw new AppError('Malformed authentication token.', 401);
  }

  // Check explicit token revocation (logout)
  const revoked = await prisma.revokedToken.findUnique({
    where: { jti: decoded.jti },
    select: { id: true },
  });
  if (revoked) {
    throw new AppError('Authentication token has been invalidated. Please log in again.', 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    include: {
      role: true,
      district: true,
      assignments: {
        where: { isActive: true },
        include: {
          checkPost: {
            select: {
              id: true,
              checkPostCode: true,
              name: true,
              districtId: true,
              operationalStatus: true,
            },
          },
        },
      },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError('User account is inactive or no longer exists.', 401);
  }

  if (user.tokenVersion !== decoded.tokenVersion) {
    throw new AppError('Session is no longer valid. Please log in again.', 401);
  }

  req.user = {
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    badgeNumber: user.badgeNumber,
    email: user.email,
    phone: user.phone,
    role: user.role.name,
    roleId: user.roleId,
    districtId: user.districtId,
    district: user.district,
    assignedCheckPostIds: user.assignments.map((a) => a.checkPostId),
    assignments: user.assignments,
  };

  req.auth = {
    jti: decoded.jti,
    exp: decoded.exp ? new Date(decoded.exp * 1000) : new Date(Date.now() + 8 * 3600 * 1000),
  };

  next();
});
