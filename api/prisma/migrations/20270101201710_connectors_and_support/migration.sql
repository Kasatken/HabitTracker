-- AlterTable
ALTER TABLE `DayNote` ADD COLUMN `disliked` VARCHAR(1000) NOT NULL DEFAULT '',
    ADD COLUMN `liked` VARCHAR(1000) NOT NULL DEFAULT '',
    ADD COLUMN `tomorrow` VARCHAR(1000) NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE `Habit` ADD COLUMN `metric` VARCHAR(40) NULL;

-- AlterTable
ALTER TABLE `Reminder` MODIFY `kind` ENUM('USUAL_HOUR', 'EVENING', 'SNOOZE', 'DIARY', 'CHECK_IN', 'FOLLOW_UP', 'SUPPORT_WEEK') NOT NULL;

-- AlterTable
ALTER TABLE `Telegram` ADD COLUMN `dialog` VARCHAR(80) NULL,
    ADD COLUMN `dialogAt` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `Connection` (
    `userId` CHAR(36) NOT NULL,
    `source` VARCHAR(32) NOT NULL,
    `secret` TEXT NOT NULL,
    `error` VARCHAR(300) NULL,
    `syncedAt` DATETIME(3) NULL,

    PRIMARY KEY (`userId`, `source`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Metric` (
    `userId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `metric` VARCHAR(40) NOT NULL,
    `value` INTEGER NOT NULL,
    `details` VARCHAR(300) NOT NULL DEFAULT '',

    PRIMARY KEY (`userId`, `date`, `metric`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Support` (
    `userId` CHAR(36) NOT NULL,
    `profile` TEXT NOT NULL,
    `hardHours` JSON NOT NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SupportMessage` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `isUser` BOOLEAN NOT NULL,
    `text` TEXT NOT NULL,
    `isNoted` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `SupportMessage_userId_createdAt_idx`(`userId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Moment` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `kind` ENUM('CALM', 'URGE', 'LAPSE') NOT NULL,
    `date` DATE NOT NULL,
    `minute` SMALLINT NOT NULL,
    `answers` TEXT NULL,

    INDEX `Moment_userId_date_idx`(`userId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiUsage` (
    `userId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `replies` INTEGER NOT NULL DEFAULT 0,
    `cost` DOUBLE NOT NULL DEFAULT 0,

    PRIMARY KEY (`userId`, `date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Connection` ADD CONSTRAINT `Connection_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Metric` ADD CONSTRAINT `Metric_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Support` ADD CONSTRAINT `Support_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SupportMessage` ADD CONSTRAINT `SupportMessage_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Moment` ADD CONSTRAINT `Moment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `AiUsage` ADD CONSTRAINT `AiUsage_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
