-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Inspection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "referenceNumber" TEXT NOT NULL,
    "vehicleId" TEXT NOT NULL,
    "checkPostId" TEXT NOT NULL,
    "officerId" TEXT NOT NULL,
    "driverId" TEXT,
    "passengerCount" INTEGER NOT NULL DEFAULT 0,
    "passengerDetails" TEXT,
    "purposeOfTravel" TEXT,
    "destinationPlace" TEXT,
    "isGoodsVehicle" BOOLEAN NOT NULL DEFAULT false,
    "goodsDescription" TEXT,
    "goodsQuantity" TEXT,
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
INSERT INTO "new_Inspection" ("checkPostId", "createdAt", "driverId", "id", "inspectionDate", "inspectionStatus", "inspectionTime", "isSimulated", "officerId", "passengerCount", "referenceNumber", "remarks", "updatedAt", "vehicleId", "violationStatus") SELECT "checkPostId", "createdAt", "driverId", "id", "inspectionDate", "inspectionStatus", "inspectionTime", "isSimulated", "officerId", "passengerCount", "referenceNumber", "remarks", "updatedAt", "vehicleId", "violationStatus" FROM "Inspection";
DROP TABLE "Inspection";
ALTER TABLE "new_Inspection" RENAME TO "Inspection";
CREATE UNIQUE INDEX "Inspection_referenceNumber_key" ON "Inspection"("referenceNumber");
CREATE INDEX "Inspection_vehicleId_idx" ON "Inspection"("vehicleId");
CREATE INDEX "Inspection_checkPostId_idx" ON "Inspection"("checkPostId");
CREATE INDEX "Inspection_officerId_idx" ON "Inspection"("officerId");
CREATE INDEX "Inspection_driverId_idx" ON "Inspection"("driverId");
CREATE INDEX "Inspection_inspectionDate_idx" ON "Inspection"("inspectionDate");
CREATE INDEX "Inspection_inspectionStatus_idx" ON "Inspection"("inspectionStatus");
CREATE INDEX "Inspection_violationStatus_idx" ON "Inspection"("violationStatus");
CREATE INDEX "Inspection_checkPostId_inspectionDate_idx" ON "Inspection"("checkPostId", "inspectionDate");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
