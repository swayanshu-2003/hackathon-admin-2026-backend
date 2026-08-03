/*
  Warnings:

  - You are about to drop the column `problem_statement` on the `judges` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE `judges` DROP COLUMN `problem_statement`;

-- CreateTable
CREATE TABLE `problem_statements` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `document` VARCHAR(191) NULL,
    `related_organization` JSON NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `problem_statements_id_key`(`id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `_JudgeProblemStatements` (
    `A` VARCHAR(191) NOT NULL,
    `B` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `_JudgeProblemStatements_AB_unique`(`A`, `B`),
    INDEX `_JudgeProblemStatements_B_index`(`B`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `_JudgeProblemStatements` ADD CONSTRAINT `_JudgeProblemStatements_A_fkey` FOREIGN KEY (`A`) REFERENCES `judges`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `_JudgeProblemStatements` ADD CONSTRAINT `_JudgeProblemStatements_B_fkey` FOREIGN KEY (`B`) REFERENCES `problem_statements`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
