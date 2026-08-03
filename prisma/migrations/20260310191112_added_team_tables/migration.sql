-- CreateTable
CREATE TABLE `teams` (
    `id` VARCHAR(191) NOT NULL,
    `team_id` VARCHAR(191) NOT NULL,
    `team_name` VARCHAR(191) NOT NULL,
    `college_id` VARCHAR(191) NULL,
    `college_name` VARCHAR(191) NOT NULL,
    `problem_statement_id` VARCHAR(191) NOT NULL,
    `mentor_name` VARCHAR(191) NOT NULL,
    `mentor_email` VARCHAR(191) NOT NULL,
    `mentor_wp` VARCHAR(191) NOT NULL,
    `mentor_phone_no` VARCHAR(191) NOT NULL,
    `mentor_department` VARCHAR(191) NOT NULL,
    `mentor_designation` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `teams_id_key`(`id`),
    UNIQUE INDEX `teams_team_id_key`(`team_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `participants` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `regd_no` VARCHAR(191) NOT NULL,
    `contact_details` VARCHAR(191) NOT NULL,
    `role` ENUM('PARTICIPANT', 'TEAM_LEAD') NOT NULL DEFAULT 'PARTICIPANT',
    `team_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `participants_id_key`(`id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `teams` ADD CONSTRAINT `teams_problem_statement_id_fkey` FOREIGN KEY (`problem_statement_id`) REFERENCES `problem_statements`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `participants` ADD CONSTRAINT `participants_team_id_fkey` FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
