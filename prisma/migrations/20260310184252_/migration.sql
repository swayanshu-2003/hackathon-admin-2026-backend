/*
  Warnings:

  - A unique constraint covering the columns `[ps_id]` on the table `problem_statements` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `ps_id` to the `problem_statements` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE `problem_statements` ADD COLUMN `ps_id` VARCHAR(191) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `problem_statements_ps_id_key` ON `problem_statements`(`ps_id`);
