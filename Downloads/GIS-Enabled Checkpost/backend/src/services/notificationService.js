import prisma from '../config/database.js';
import { ROLES } from '../utils/constants.js';

export const createNotification = async ({
  userId,
  category,
  title,
  message,
  entityType = null,
  entityRef = null,
}) => {
  return prisma.notification.create({
    data: {
      userId,
      category,
      title,
      message,
      entityType,
      entityRef,
      deliveryChannel: 'IN_APP_DB',
    },
  });
};

/**
 * Fan out an in-app database notification to district officers of a district
 * and all active senior admins.
 */
export const notifyOversightUsers = async ({
  districtId,
  category,
  title,
  message,
  entityType = null,
  entityRef = null,
  excludeUserId = null,
}) => {
  const recipients = await prisma.user.findMany({
    where: {
      isActive: true,
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
      OR: [
        { role: { name: ROLES.SENIOR_ADMIN } },
        ...(districtId
          ? [{ role: { name: ROLES.DISTRICT_OFFICER }, districtId }]
          : []),
      ],
    },
    select: { id: true },
  });

  if (recipients.length === 0) return [];

  const data = recipients.map((r) => ({
    userId: r.id,
    category,
    title,
    message,
    entityType,
    entityRef,
    deliveryChannel: 'IN_APP_DB',
  }));

  await prisma.notification.createMany({ data });
  return recipients.map((r) => r.id);
};
