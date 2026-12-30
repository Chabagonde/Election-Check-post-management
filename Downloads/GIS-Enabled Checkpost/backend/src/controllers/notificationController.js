import prisma from '../config/database.js';
import { recordAudit } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { AUDIT_ACTIONS } from '../utils/constants.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const createUserNotification = asyncHandler(async (req, res) => {
  const { userId, category, title, message, entityType, entityRef } = req.validated.body;

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new AppError('Recipient user not found.', 404);

  const notification = await createNotification({
    userId,
    category,
    title,
    message,
    entityType: entityType || null,
    entityRef: entityRef || null,
  });

  await recordAudit({
    userId: req.user.id,
    action: AUDIT_ACTIONS.NOTIFICATION_CREATED,
    entityType: 'Notification',
    entityRef: notification.id,
    changes: { recipientUsername: user.username, category, title },
    req,
  });

  return sendSuccess(
    res,
    'In-app notification created (no external SMS/email/push dispatched).',
    { notification },
    201
  );
});

export const listMyNotifications = asyncHandler(async (req, res) => {
  const { category, isRead } = req.validated.query;
  const { page, limit, skip } = parsePagination(req.validated.query);

  const where = { userId: req.user.id };
  if (category) where.category = category;
  if (isRead !== undefined) where.isRead = isRead === 'true';

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId: req.user.id, isRead: false } }),
  ]);

  return sendSuccess(res, 'Notifications retrieved successfully', {
    notifications,
    unreadCount,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const listUnreadNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const where = { userId: req.user.id, isRead: false };

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
  ]);

  return sendSuccess(res, 'Unread notifications retrieved successfully', {
    notifications,
    unreadCount: total,
    pagination: buildPaginationMeta(total, page, limit),
  });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.validated.params;
  const existing = await prisma.notification.findUnique({ where: { id } });
  if (!existing || existing.userId !== req.user.id) {
    throw new AppError('Notification not found.', 404);
  }

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead: true, readAt: existing.readAt || new Date() },
  });

  return sendSuccess(res, 'Notification marked as read', { notification: updated });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { userId: req.user.id, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  return sendSuccess(res, 'All unread notifications marked as read', {
    updatedCount: result.count,
  });
});
