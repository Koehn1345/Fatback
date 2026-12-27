-- CreateEnum
CREATE TYPE "Meal" AS ENUM ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACKS');

-- CreateEnum
CREATE TYPE "FoodSource" AS ENUM ('MANUAL', 'USDA', 'OPEN_FOOD_FACTS', 'AI_ESTIMATE');

-- CreateEnum
CREATE TYPE "Basis" AS ENUM ('PER_100G', 'PER_100ML', 'PER_SERVING');

-- CreateEnum
CREATE TYPE "Unit" AS ENUM ('SERVING', 'G', 'OZ', 'ML', 'FL_OZ');

-- CreateTable
CREATE TABLE "Food" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "source" "FoodSource" NOT NULL,
    "sourceId" TEXT,
    "barcode" VARCHAR(14),
    "basis" "Basis" NOT NULL,
    "calories" DECIMAL(9,3),
    "proteinG" DECIMAL(9,3),
    "carbsG" DECIMAL(9,3),
    "fatG" DECIMAL(9,3),
    "sugarG" DECIMAL(9,3),
    "servingSize" DECIMAL(9,3),
    "servingLabel" TEXT,
    "isFavorite" BOOLEAN NOT NULL DEFAULT false,
    "correctedAt" TIMESTAMPTZ,
    "archivedAt" TIMESTAMPTZ,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "Food_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogEntry" (
    "id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "meal" "Meal" NOT NULL,
    "foodId" UUID,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "source" "FoodSource" NOT NULL,
    "amount" DECIMAL(9,3) NOT NULL DEFAULT 1,
    "unit" "Unit" NOT NULL DEFAULT 'SERVING',
    "calories" DECIMAL(9,3),
    "proteinG" DECIMAL(9,3),
    "carbsG" DECIMAL(9,3),
    "fatG" DECIMAL(9,3),
    "sugarG" DECIMAL(9,3),
    "basis" "Basis",
    "baseCalories" DECIMAL(9,3),
    "baseProteinG" DECIMAL(9,3),
    "baseCarbsG" DECIMAL(9,3),
    "baseFatG" DECIMAL(9,3),
    "baseSugarG" DECIMAL(9,3),
    "servingSize" DECIMAL(9,3),
    "servingLabel" TEXT,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "LogEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedMeal" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "SavedMeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedMealItem" (
    "id" UUID NOT NULL,
    "mealId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "foodId" UUID,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(9,3) NOT NULL DEFAULT 1,
    "unit" "Unit" NOT NULL DEFAULT 'SERVING',
    "calories" DECIMAL(9,3),
    "proteinG" DECIMAL(9,3),
    "carbsG" DECIMAL(9,3),
    "fatG" DECIMAL(9,3),
    "sugarG" DECIMAL(9,3),

    CONSTRAINT "SavedMealItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TargetPlan" (
    "id" UUID NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TargetPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TargetPlanDay" (
    "planId" UUID NOT NULL,
    "weekday" SMALLINT NOT NULL,
    "calories" INTEGER NOT NULL,
    "proteinG" INTEGER,
    "carbsG" INTEGER,
    "fatG" INTEGER,
    "sugarG" INTEGER,

    CONSTRAINT "TargetPlanDay_pkey" PRIMARY KEY ("planId","weekday")
);

-- CreateTable
CREATE TABLE "TargetOverride" (
    "day" DATE NOT NULL,
    "calories" INTEGER NOT NULL,
    "proteinG" INTEGER,
    "carbsG" INTEGER,
    "fatG" INTEGER,
    "sugarG" INTEGER,

    CONSTRAINT "TargetOverride_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "Settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "timezone" TEXT NOT NULL DEFAULT 'America/Los_Angeles',

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScanUsage" (
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ScanUsage_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "LoginThrottle" (
    "key" TEXT NOT NULL,
    "failures" INTEGER NOT NULL DEFAULT 0,
    "windowStart" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMPTZ,

    CONSTRAINT "LoginThrottle_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "Food_barcode_key" ON "Food"("barcode");

-- CreateIndex
CREATE INDEX "Food_name_idx" ON "Food"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Food_source_sourceId_key" ON "Food"("source", "sourceId");

-- CreateIndex
CREATE INDEX "LogEntry_day_meal_idx" ON "LogEntry"("day", "meal");

-- CreateIndex
CREATE INDEX "LogEntry_foodId_createdAt_idx" ON "LogEntry"("foodId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SavedMealItem_mealId_position_key" ON "SavedMealItem"("mealId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "TargetPlan_effectiveFrom_key" ON "TargetPlan"("effectiveFrom");

-- AddForeignKey
ALTER TABLE "LogEntry" ADD CONSTRAINT "LogEntry_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedMealItem" ADD CONSTRAINT "SavedMealItem_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "SavedMeal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedMealItem" ADD CONSTRAINT "SavedMealItem_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TargetPlanDay" ADD CONSTRAINT "TargetPlanDay_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TargetPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Rules Prisma's schema language can't express.
ALTER TABLE "Food" ADD CONSTRAINT "Food_values_check" CHECK (
  "calories" >= 0 AND "proteinG" >= 0 AND "carbsG" >= 0 AND "fatG" >= 0 AND "sugarG" >= 0 AND "servingSize" > 0
);
ALTER TABLE "Food" ADD CONSTRAINT "Food_basis_check" CHECK ("basis" <> 'PER_SERVING' OR "servingSize" IS NULL);
ALTER TABLE "Food" ADD CONSTRAINT "Food_barcode_check" CHECK ("barcode" ~ '^[0-9]{14}$');
ALTER TABLE "LogEntry" ADD CONSTRAINT "LogEntry_values_check" CHECK (
  "amount" > 0 AND "calories" >= 0 AND "proteinG" >= 0 AND "carbsG" >= 0 AND "fatG" >= 0 AND "sugarG" >= 0 AND "servingSize" > 0
);
ALTER TABLE "SavedMealItem" ADD CONSTRAINT "SavedMealItem_values_check" CHECK (
  "amount" > 0 AND "calories" >= 0 AND "proteinG" >= 0 AND "carbsG" >= 0 AND "fatG" >= 0 AND "sugarG" >= 0
);
ALTER TABLE "TargetPlanDay" ADD CONSTRAINT "TargetPlanDay_values_check" CHECK (
  "weekday" BETWEEN 0 AND 6 AND "calories" > 0 AND "proteinG" >= 0 AND "carbsG" >= 0 AND "fatG" >= 0 AND "sugarG" >= 0
);
ALTER TABLE "TargetOverride" ADD CONSTRAINT "TargetOverride_values_check" CHECK (
  "calories" > 0 AND "proteinG" >= 0 AND "carbsG" >= 0 AND "fatG" >= 0 AND "sugarG" >= 0
);
ALTER TABLE "Settings" ADD CONSTRAINT "Settings_single_row_check" CHECK ("id" = 1);
