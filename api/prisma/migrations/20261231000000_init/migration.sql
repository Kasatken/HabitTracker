-- CreateTable
CREATE TABLE `User` (
    `id` CHAR(36) NOT NULL,
    -- Точное сравнение: иначе MySQL считает jose@ и josé@ одним человеком.
    `login` VARCHAR(320) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    `timezone` VARCHAR(191) NOT NULL,
    `closedThrough` DATE NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `User_login_key`(`login`),
    INDEX `User_closedThrough_idx`(`closedThrough`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Habit` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `icon` VARCHAR(191) NOT NULL,
    `color` VARCHAR(191) NOT NULL,
    `fullGoal` VARCHAR(191) NOT NULL,
    `minimumGoal` VARCHAR(191) NOT NULL,
    `weekdays` JSON NOT NULL,
    `startsOn` DATE NOT NULL,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Habit_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Entry` (
    `habitId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `status` ENUM('FULL', 'MINIMUM', 'MISSED', 'FROZEN', 'MOVED') NOT NULL,
    `completedMinute` SMALLINT NULL,
    `movedTo` DATE NULL,
    `missReason` ENUM('SLEEP', 'OVERLOAD', 'FORGOT', 'NO_ENERGY', 'SKIPPED') NULL,

    INDEX `Entry_date_idx`(`date`),
    PRIMARY KEY (`habitId`, `date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `FreezeDay` (
    `userId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `reason` ENUM('SICK', 'TRAVEL', 'EMERGENCY') NOT NULL,

    PRIMARY KEY (`userId`, `date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RiskModel` (
    `userId` CHAR(36) NOT NULL,
    `weights` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Habit` ADD CONSTRAINT `Habit_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Entry` ADD CONSTRAINT `Entry_habitId_fkey` FOREIGN KEY (`habitId`) REFERENCES `Habit`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `FreezeDay` ADD CONSTRAINT `FreezeDay_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RiskModel` ADD CONSTRAINT `RiskModel_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

