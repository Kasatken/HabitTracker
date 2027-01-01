-- CreateTable
CREATE TABLE `Telegram` (
    `userId` CHAR(36) NOT NULL,
    `chatId` VARCHAR(32) NOT NULL,
    `isStrict` BOOLEAN NOT NULL DEFAULT false,
    `hardDay` DATE NULL,

    UNIQUE INDEX `Telegram_chatId_key`(`chatId`),
    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Reminder` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `date` DATE NOT NULL,
    `kind` ENUM('USUAL_HOUR', 'EVENING', 'SNOOZE') NOT NULL,
    `habitId` CHAR(36) NULL,
    `dueAt` DATETIME(3) NOT NULL,
    `sentAt` DATETIME(3) NULL,

    INDEX `Reminder_userId_date_idx`(`userId`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Telegram` ADD CONSTRAINT `Telegram_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Reminder` ADD CONSTRAINT `Reminder_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
