package main

import (
	"context"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

const (
	backupSuffix = ".sql.gz.enc"
	// Больше Telegram от бота не принимает.
	maxBackupBytes = 49 << 20
)

// backupFolder следит за папкой, куда каждую ночь ложатся зашифрованные копии базы.
type backupFolder struct {
	path   string
	sentAt time.Time
}

// sendBackup раз в неделю отправляет хозяину свежую копию: на случай, если сломается сам сервер.
func (b *bot) sendBackup(ctx context.Context) {
	path, changedAt := b.backups.newest()
	if path == "" || !changedAt.After(b.backups.sentAt) {
		return
	}
	b.backups.sentAt = changedAt
	if changedAt.Weekday() != time.Sunday || b.owner == 0 {
		return
	}
	data, err := readSmallFile(path)
	if err == nil {
		err = b.telegram.sendFile(ctx, b.owner, filepath.Base(path), data,
			"Копия базы за неделю. Она зашифрована, открыть её можно только с SECRET_KEY из .env.")
	}
	if err != nil {
		slog.Error("не отправил копию базы", "ошибка", err)
	}
}

func (f backupFolder) newest() (string, time.Time) {
	if f.path == "" {
		return "", time.Time{}
	}
	files, err := os.ReadDir(f.path)
	if err != nil {
		return "", time.Time{}
	}
	// В именах дата, поэтому последний по алфавиту файл самый новый.
	for _, file := range slices.Backward(files) {
		if info, err := file.Info(); err == nil && strings.HasSuffix(file.Name(), backupSuffix) {
			return filepath.Join(f.path, file.Name()), info.ModTime()
		}
	}
	return "", time.Time{}
}

func readSmallFile(path string) ([]byte, error) {
	info, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	if info.Size() > maxBackupBytes {
		return nil, &trackerError{Message: "копия больше 49 МБ, Telegram её не примет"}
	}
	return os.ReadFile(path)
}
