-- AlterTable
ALTER TABLE `Habit` ADD COLUMN `step` INTEGER NULL;

-- CreateTable
CREATE TABLE `Amount` (
    `habitId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `value` INTEGER NOT NULL,

    PRIMARY KEY (`habitId`, `date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DayNote` (
    `userId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `mood` TINYINT NOT NULL,
    `text` VARCHAR(2000) NOT NULL,

    PRIMARY KEY (`userId`, `date`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Amount` ADD CONSTRAINT `Amount_habitId_fkey` FOREIGN KEY (`habitId`) REFERENCES `Habit`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `DayNote` ADD CONSTRAINT `DayNote_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
