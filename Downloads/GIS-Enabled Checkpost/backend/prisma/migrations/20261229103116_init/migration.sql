-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "badgeNumber" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "roleId" TEXT NOT NULL,
    "districtId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "User_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RevokedToken" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "jti" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "revokedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RevokedToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "District" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "stateName" TEXT NOT NULL DEFAULT 'Demo State',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "CheckPost" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "checkPostCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "districtId" TEXT NOT NULL,
    "locationDescription" TEXT NOT NULL,
    "latitude" REAL NOT NULL,
    "longitude" REAL NOT NULL,
    "operationalStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CheckPost_districtId_fkey" FOREIGN KEY ("districtId") REFERENCES "District" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OfficerAssignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "checkPostId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "assignedById" TEXT,
    "shiftLabel" TEXT NOT NULL DEFAULT 'GENERAL',
    "assignedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removedAt" DATETIME,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "remarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "OfficerAssignment_checkPostId_fkey" FOREIGN KEY ("checkPostId") REFERENCES "CheckPost" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OfficerAssignment_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "OfficerAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Vehicle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "registrationNumber" TEXT NOT NULL,
    "vehicleCategory" TEXT NOT NULL,
    "vehicleType" TEXT NOT NULL,
    "makeModel" TEXT,
    "color" TEXT,
    "ownerName" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Driver" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "fullName" TEXT NOT NULL,
    "contactNumber" TEXT,
    "drivingLicenceRef" TEXT,
    "remarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Passenger" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "inspectionId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "contactReference" TEXT,
    "roleLabel" TEXT NOT NULL DEFAULT 'CO_PASSENGER',
    "remarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Passenger_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Inspection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "checkPostId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "driverId" TEXT,
    "passengerCount" INTEGER NOT NULL DEFAULT 0,
    "inspectionDate" DATETIME NOT NULL,
    "inspectionTime" TEXT NOT NULL,
    "remarks" TEXT,
    "inspectionStatus" TEXT NOT NULL DEFAULT 'OPEN',
    "violationStatus" TEXT NOT NULL DEFAULT 'NONE',
    "isSimulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Inspection_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Inspection_checkPostId_fkey" FOREIGN KEY ("checkPostId") REFERENCES "CheckPost" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Inspection_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Inspection_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "Driver" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DocumentVerification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "inspectionId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "documentNumberRef" TEXT,
    "issuerName" TEXT,
    "expiryDate" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "verificationRemarks" TEXT,
    "externalVerificationNote" TEXT NOT NULL DEFAULT 'Uploaded document is not automatically authenticated. Status reflects authorized officer review only; external verification must be integrated separately.',
    "submittedById" TEXT NOT NULL,
    "verifiedById" TEXT,
    "verifiedAt" DATETIME,
    "originalFilename" TEXT,
    "storedFilename" TEXT,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "sha256Hash" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DocumentVerification_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DocumentVerification_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DocumentVerification_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "CashInspection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "inspectionId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "declaredAmount" REAL NOT NULL,
    "inspectedAmount" REAL NOT NULL,
    "discrepancyAmount" REAL NOT NULL,
    "hasDiscrepancy" BOOLEAN NOT NULL DEFAULT false,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "inspectedAt" DATETIME NOT NULL,
    "remarks" TEXT,
    "reviewStatus" TEXT NOT NULL DEFAULT 'RECORDED',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CashInspection_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "CashInspection_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "GoodsInspection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "inspectionId" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "goodsDescription" TEXT NOT NULL,
    "quantity" REAL NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'UNITS',
    "estimatedValue" REAL NOT NULL,
    "hasDiscrepancy" BOOLEAN NOT NULL DEFAULT false,
    "remarks" TEXT,
    "reviewStatus" TEXT NOT NULL DEFAULT 'RECORDED',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "GoodsInspection_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GoodsInspection_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "Vehicle" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GoodsInspection_officerId_fkey" FOREIGN KEY ("officerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Evidence" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "originalFilename" TEXT NOT NULL,
    "storedFilename" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "sha256Hash" TEXT NOT NULL,
    "inspectionId" TEXT,
    "violationId" TEXT,
    "incidentId" TEXT,
    "checkPostId" TEXT NOT NULL,
    "submittedLatitude" REAL,
    "submittedLongitude" REAL,
    "metadataTrustLabel" TEXT NOT NULL DEFAULT 'CLIENT_SUBMITTED_UNVERIFIED',
    "uploadedById" TEXT NOT NULL,
    "submittedCaptureTimestamp" DATETIME,
    "uploadTimestamp" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "description" TEXT,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" DATETIME,
    "deletedById" TEXT,
    "deletionReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Evidence_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Evidence_violationId_fkey" FOREIGN KEY ("violationId") REFERENCES "Violation" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Evidence_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "Incident" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Evidence_checkPostId_fkey" FOREIGN KEY ("checkPostId") REFERENCES "CheckPost" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Evidence_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Evidence_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Violation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "vehicleRegistration" TEXT NOT NULL,
    "inspectionId" TEXT NOT NULL,
    "checkPostId" TEXT NOT NULL,
    "reportingOfficerId" TEXT NOT NULL,
    "occurredAt" DATETIME NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolutionRemarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Violation_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Violation_checkPostId_fkey" FOREIGN KEY ("checkPostId") REFERENCES "CheckPost" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Violation_reportingOfficerId_fkey" FOREIGN KEY ("reportingOfficerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'REPORTED',
    "checkPostId" TEXT NOT NULL,
    "inspectionId" TEXT,
    "reportedById" TEXT NOT NULL,
    "assignedToId" TEXT,
    "occurredAt" DATETIME NOT NULL,
    "resolvedAt" DATETIME,
    "resolutionRemarks" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Incident_checkPostId_fkey" FOREIGN KEY ("checkPostId") REFERENCES "CheckPost" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Incident_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "Inspection" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Incident_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Incident_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "entityType" TEXT,
    "entityRef" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" DATETIME,
    "deliveryChannel" TEXT NOT NULL DEFAULT 'IN_APP_DB',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityRef" TEXT,
    "changesJson" TEXT,
    "correlationId" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_badgeNumber_key" ON "User"("badgeNumber");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_roleId_idx" ON "User"("roleId");

-- CreateIndex
CREATE INDEX "User_districtId_idx" ON "User"("districtId");

-- CreateIndex
CREATE INDEX "User_isActive_idx" ON "User"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "RevokedToken_jti_key" ON "RevokedToken"("jti");

-- CreateIndex
CREATE INDEX "RevokedToken_userId_idx" ON "RevokedToken"("userId");

-- CreateIndex
CREATE INDEX "RevokedToken_expiresAt_idx" ON "RevokedToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "District_code_key" ON "District"("code");

-- CreateIndex
CREATE UNIQUE INDEX "District_name_key" ON "District"("name");

-- CreateIndex
CREATE INDEX "District_isActive_idx" ON "District"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "CheckPost_checkPostCode_key" ON "CheckPost"("checkPostCode");

-- CreateIndex
CREATE INDEX "CheckPost_districtId_idx" ON "CheckPost"("districtId");

-- CreateIndex
CREATE INDEX "CheckPost_operationalStatus_idx" ON "CheckPost"("operationalStatus");

-- CreateIndex
CREATE INDEX "CheckPost_districtId_operationalStatus_idx" ON "CheckPost"("districtId", "operationalStatus");

-- CreateIndex
CREATE INDEX "OfficerAssignment_checkPostId_isActive_idx" ON "OfficerAssignment"("checkPostId", "isActive");

-- CreateIndex
CREATE INDEX "OfficerAssignment_officerId_isActive_idx" ON "OfficerAssignment"("officerId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Vehicle_registrationNumber_key" ON "Vehicle"("registrationNumber");

-- CreateIndex
CREATE INDEX "Vehicle_vehicleCategory_idx" ON "Vehicle"("vehicleCategory");

-- CreateIndex
CREATE INDEX "Vehicle_vehicleType_idx" ON "Vehicle"("vehicleType");

-- CreateIndex
CREATE INDEX "Driver_drivingLicenceRef_idx" ON "Driver"("drivingLicenceRef");

-- CreateIndex
CREATE INDEX "Passenger_inspectionId_idx" ON "Passenger"("inspectionId");

-- CreateIndex
CREATE UNIQUE INDEX "Inspection_referenceNumber_key" ON "Inspection"("referenceNumber");

-- CreateIndex
CREATE INDEX "Inspection_vehicleId_idx" ON "Inspection"("vehicleId");

-- CreateIndex
CREATE INDEX "Inspection_checkPostId_idx" ON "Inspection"("checkPostId");

-- CreateIndex
CREATE INDEX "Inspection_officerId_idx" ON "Inspection"("officerId");

-- CreateIndex
CREATE INDEX "Inspection_driverId_idx" ON "Inspection"("driverId");

-- CreateIndex
CREATE INDEX "Inspection_inspectionDate_idx" ON "Inspection"("inspectionDate");

-- CreateIndex
CREATE INDEX "Inspection_inspectionStatus_idx" ON "Inspection"("inspectionStatus");

-- CreateIndex
CREATE INDEX "Inspection_violationStatus_idx" ON "Inspection"("violationStatus");

-- CreateIndex
CREATE INDEX "Inspection_checkPostId_inspectionDate_idx" ON "Inspection"("checkPostId", "inspectionDate");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVerification_storedFilename_key" ON "DocumentVerification"("storedFilename");

-- CreateIndex
CREATE INDEX "DocumentVerification_inspectionId_idx" ON "DocumentVerification"("inspectionId");

-- CreateIndex
CREATE INDEX "DocumentVerification_category_idx" ON "DocumentVerification"("category");

-- CreateIndex
CREATE INDEX "DocumentVerification_status_idx" ON "DocumentVerification"("status");

-- CreateIndex
CREATE INDEX "DocumentVerification_submittedById_idx" ON "DocumentVerification"("submittedById");

-- CreateIndex
CREATE INDEX "DocumentVerification_verifiedById_idx" ON "DocumentVerification"("verifiedById");

-- CreateIndex
CREATE UNIQUE INDEX "CashInspection_referenceNumber_key" ON "CashInspection"("referenceNumber");

-- CreateIndex
CREATE INDEX "CashInspection_inspectionId_idx" ON "CashInspection"("inspectionId");

-- CreateIndex
CREATE INDEX "CashInspection_officerId_idx" ON "CashInspection"("officerId");

-- CreateIndex
CREATE INDEX "CashInspection_hasDiscrepancy_idx" ON "CashInspection"("hasDiscrepancy");

-- CreateIndex
CREATE INDEX "CashInspection_reviewStatus_idx" ON "CashInspection"("reviewStatus");

-- CreateIndex
CREATE INDEX "CashInspection_inspectedAt_idx" ON "CashInspection"("inspectedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GoodsInspection_referenceNumber_key" ON "GoodsInspection"("referenceNumber");

-- CreateIndex
CREATE INDEX "GoodsInspection_inspectionId_idx" ON "GoodsInspection"("inspectionId");

-- CreateIndex
CREATE INDEX "GoodsInspection_vehicleId_idx" ON "GoodsInspection"("vehicleId");

-- CreateIndex
CREATE INDEX "GoodsInspection_officerId_idx" ON "GoodsInspection"("officerId");

-- CreateIndex
CREATE INDEX "GoodsInspection_hasDiscrepancy_idx" ON "GoodsInspection"("hasDiscrepancy");

-- CreateIndex
CREATE INDEX "GoodsInspection_reviewStatus_idx" ON "GoodsInspection"("reviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "Evidence_referenceNumber_key" ON "Evidence"("referenceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Evidence_storedFilename_key" ON "Evidence"("storedFilename");

-- CreateIndex
CREATE INDEX "Evidence_checkPostId_idx" ON "Evidence"("checkPostId");

-- CreateIndex
CREATE INDEX "Evidence_inspectionId_idx" ON "Evidence"("inspectionId");

-- CreateIndex
CREATE INDEX "Evidence_violationId_idx" ON "Evidence"("violationId");

-- CreateIndex
CREATE INDEX "Evidence_incidentId_idx" ON "Evidence"("incidentId");

-- CreateIndex
CREATE INDEX "Evidence_uploadedById_idx" ON "Evidence"("uploadedById");

-- CreateIndex
CREATE INDEX "Evidence_isDeleted_idx" ON "Evidence"("isDeleted");

-- CreateIndex
CREATE UNIQUE INDEX "Violation_referenceNumber_key" ON "Violation"("referenceNumber");

-- CreateIndex
CREATE INDEX "Violation_inspectionId_idx" ON "Violation"("inspectionId");

-- CreateIndex
CREATE INDEX "Violation_checkPostId_idx" ON "Violation"("checkPostId");

-- CreateIndex
CREATE INDEX "Violation_reportingOfficerId_idx" ON "Violation"("reportingOfficerId");

-- CreateIndex
CREATE INDEX "Violation_vehicleRegistration_idx" ON "Violation"("vehicleRegistration");

-- CreateIndex
CREATE INDEX "Violation_severity_idx" ON "Violation"("severity");

-- CreateIndex
CREATE INDEX "Violation_status_idx" ON "Violation"("status");

-- CreateIndex
CREATE INDEX "Violation_occurredAt_idx" ON "Violation"("occurredAt");

-- CreateIndex
CREATE UNIQUE INDEX "Incident_referenceNumber_key" ON "Incident"("referenceNumber");

-- CreateIndex
CREATE INDEX "Incident_checkPostId_idx" ON "Incident"("checkPostId");

-- CreateIndex
CREATE INDEX "Incident_inspectionId_idx" ON "Incident"("inspectionId");

-- CreateIndex
CREATE INDEX "Incident_reportedById_idx" ON "Incident"("reportedById");

-- CreateIndex
CREATE INDEX "Incident_assignedToId_idx" ON "Incident"("assignedToId");

-- CreateIndex
CREATE INDEX "Incident_severity_idx" ON "Incident"("severity");

-- CreateIndex
CREATE INDEX "Incident_status_idx" ON "Incident"("status");

-- CreateIndex
CREATE INDEX "Incident_occurredAt_idx" ON "Incident"("occurredAt");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_category_idx" ON "Notification"("category");

-- CreateIndex
CREATE INDEX "Notification_createdAt_idx" ON "Notification"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityRef_idx" ON "AuditLog"("entityType", "entityRef");

-- CreateIndex
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");

-- CreateIndex
CREATE INDEX "AuditLog_correlationId_idx" ON "AuditLog"("correlationId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
