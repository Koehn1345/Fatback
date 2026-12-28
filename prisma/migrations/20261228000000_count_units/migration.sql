-- AlterTable
ALTER TABLE "Food" ADD COLUMN     "unitsLoadedAt" TIMESTAMPTZ;

-- AlterTable
ALTER TABLE "LogEntry" ADD COLUMN     "foodUnitId" UUID;

-- AlterTable
ALTER TABLE "SavedMealItem" ADD COLUMN     "foodUnitId" UUID;

-- CreateTable
CREATE TABLE "FoodUnit" (
    "id" UUID NOT NULL,
    "foodId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "size" DECIMAL(9,3) NOT NULL,
    "isEstimate" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "FoodUnit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FoodUnit_foodId_position_key" ON "FoodUnit"("foodId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "FoodUnit_foodId_name_key" ON "FoodUnit"("foodId", "name");

-- AddForeignKey
ALTER TABLE "FoodUnit" ADD CONSTRAINT "FoodUnit_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogEntry" ADD CONSTRAINT "LogEntry_foodUnitId_fkey" FOREIGN KEY ("foodUnitId") REFERENCES "FoodUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedMealItem" ADD CONSTRAINT "SavedMealItem_foodUnitId_fkey" FOREIGN KEY ("foodUnitId") REFERENCES "FoodUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "FoodUnit" ADD CONSTRAINT "FoodUnit_values_check" CHECK ("size" > 0 AND "name" <> '');

-- Each food's serving becomes its first count unit. Logged entries aren't touched.
-- "1 slice" becomes "slice". "6 cookies" stays whole, as "serving (6 cookies)".
INSERT INTO "FoodUnit" ("id", "foodId", "position", "name", "size")
SELECT
  gen_random_uuid(), "id", 0,
  CASE
    WHEN trim(coalesce("servingLabel", '')) ~ '^1?$' THEN 'serving'
    WHEN trim("servingLabel") ~ '^1 +[^0-9/ ]' THEN regexp_replace(trim("servingLabel"), '^1 +', '')
    WHEN trim("servingLabel") ~ '^[0-9.]' THEN 'serving (' || trim("servingLabel") || ')'
    ELSE trim("servingLabel")
  END,
  CASE WHEN "basis" = 'PER_SERVING' THEN 1 ELSE "servingSize" END
FROM "Food"
WHERE "basis" = 'PER_SERVING' OR "servingSize" IS NOT NULL;
