// Бот трекера привычек: показывает день, принимает отметки и напоминает.
// Все решения принимает трекер, бот только разговаривает с Telegram.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"
)

func main() {
	if err := run(); err != nil {
		slog.Error("бот остановлен", "причина", err)
		os.Exit(1)
	}
}

func run() error {
	for _, name := range []string{"TELEGRAM_TOKEN", "BOT_SECRET"} {
		if os.Getenv(name) == "" {
			return fmt.Errorf("настройка %s пустая: впиши её в .env и выполни docker compose up -d", name)
		}
	}
	token, secret := os.Getenv("TELEGRAM_TOKEN"), os.Getenv("BOT_SECRET")

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	client := &http.Client{Transport: &http.Transport{
		Proxy:               http.ProxyFromEnvironment,
		ForceAttemptHTTP2:   true,
		MaxIdleConnsPerHost: 8,
		IdleConnTimeout:     2 * time.Minute,
		TLSHandshakeTimeout: 10 * time.Second,
	}}
	// Без номера хозяина бот никого не слушает и только подсказывает этот номер.
	owner, err := strconv.ParseInt(env("TELEGRAM_OWNER_ID", "0"), 10, 64)
	if err != nil {
		return errors.New("TELEGRAM_OWNER_ID должен быть числом, его подскажет сам бот")
	}
	b := &bot{
		owner:    owner,
		backups:  backupFolder{path: os.Getenv("BACKUP_DIR"), sentAt: time.Now()},
		telegram: newTelegram(client, env("TELEGRAM_API", "https://api.telegram.org"), token),
		tracker:  &tracker{client: client, base: env("TRACKER_URL", "http://app:3000"), secret: secret},
	}

	name, err := b.introduce(ctx)
	if err != nil {
		return err
	}
	slog.Info("бот запущен", "имя", name, "только для хозяина", owner != 0)

	reminders := make(chan struct{})
	go func() {
		defer close(reminders)
		b.remind(ctx, name)
	}()
	b.listen(ctx)
	<-reminders
	slog.Info("бот выключен")
	return nil
}

// introduce узнаёт имя бота и заполняет его меню. Ждёт, если сети ещё нет.
func (b *bot) introduce(ctx context.Context) (string, error) {
	for wait := time.Second; ; wait = min(wait*2, time.Minute) {
		name, err := b.telegram.setUp(ctx)
		if err == nil {
			return name, nil
		}
		// Неверный токен сам не исправится, ждать нечего.
		if refusal, ok := errors.AsType[*telegramError](err); ok && refusal.Code == http.StatusUnauthorized {
			return "", errors.New("Telegram не принял TELEGRAM_TOKEN")
		}
		slog.Warn("Telegram недоступен", "ошибка", err)
		if !sleep(ctx, wait) {
			return "", fmt.Errorf("запуск прерван: %w", ctx.Err())
		}
	}
}

// sleep ждёт и отвечает false, если бота уже выключают.
func sleep(ctx context.Context, duration time.Duration) bool {
	select {
	case <-ctx.Done():
		return false
	case <-time.After(duration):
		return true
	}
}

func env(name, fallback string) string {
	if value := os.Getenv(name); value != "" {
		return value
	}
	return fallback
}
