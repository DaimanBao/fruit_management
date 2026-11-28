-- CreateEnum
CREATE TYPE "VoucherUsageStatus" AS ENUM ('ACTIVE', 'RELEASED');

-- CreateTable
CREATE TABLE "ProductDiscount" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(1000),
    "discountPercent" DECIMAL(5,2) NOT NULL,
    "applyToAll" BOOLEAN NOT NULL DEFAULT false,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "ProductDiscount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductDiscountItem" (
    "id" UUID NOT NULL,
    "productDiscountId" UUID NOT NULL,
    "supplierProductId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductDiscountItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Voucher" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(1000),
    "discountAmount" DECIMAL(18,2) NOT NULL,
    "minOrderAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "usageLimit" INTEGER NOT NULL,
    "perUserLimit" INTEGER NOT NULL DEFAULT 1,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoucherUsage" (
    "id" UUID NOT NULL,
    "voucherId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "discountAmount" DECIMAL(18,2) NOT NULL,
    "status" "VoucherUsageStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "VoucherUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductDiscount_code_key" ON "ProductDiscount"("code");

-- CreateIndex
CREATE INDEX "ProductDiscount_isActive_startAt_endAt_idx" ON "ProductDiscount"("isActive", "startAt", "endAt");

-- CreateIndex
CREATE INDEX "ProductDiscount_deletedAt_idx" ON "ProductDiscount"("deletedAt");

-- CreateIndex
CREATE INDEX "ProductDiscountItem_supplierProductId_idx" ON "ProductDiscountItem"("supplierProductId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductDiscountItem_productDiscountId_supplierProductId_key" ON "ProductDiscountItem"("productDiscountId", "supplierProductId");

-- CreateIndex
CREATE UNIQUE INDEX "Voucher_code_key" ON "Voucher"("code");

-- CreateIndex
CREATE INDEX "Voucher_isActive_startAt_endAt_idx" ON "Voucher"("isActive", "startAt", "endAt");

-- CreateIndex
CREATE INDEX "Voucher_deletedAt_idx" ON "Voucher"("deletedAt");

-- CreateIndex
CREATE INDEX "VoucherUsage_voucherId_userId_status_idx" ON "VoucherUsage"("voucherId", "userId", "status");

-- CreateIndex
CREATE INDEX "VoucherUsage_orderId_idx" ON "VoucherUsage"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "VoucherUsage_voucherId_orderId_key" ON "VoucherUsage"("voucherId", "orderId");

-- AddForeignKey
ALTER TABLE "ProductDiscountItem" ADD CONSTRAINT "ProductDiscountItem_productDiscountId_fkey" FOREIGN KEY ("productDiscountId") REFERENCES "ProductDiscount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoucherUsage" ADD CONSTRAINT "VoucherUsage_voucherId_fkey" FOREIGN KEY ("voucherId") REFERENCES "Voucher"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
