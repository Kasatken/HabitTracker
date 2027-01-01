package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const talkTimeout = 90 * time.Second

// Те же поля, что в api/src/contract.ts.

type day struct {
	Date               string  `json:"date"`
	Closed             int     `json:"closed"`
	Total              int     `json:"total"`
	Points             int     `json:"points"`
	IsPaused           bool    `json:"isPaused"`
	IsStrict           bool    `json:"isStrict"`
	IsHardDay          bool    `json:"isHardDay"`
	HasMissedYesterday bool    `json:"hasMissedYesterday"`
	Note               *note   `json:"note"`
	Habits             []habit `json:"habits"`
	// Work — работа за день по данным коннекторов, готовыми строками.
	Work []string `json:"work"`
}

// answer — что показать в ответ. Слова и порядок вопросов выбирает трекер.
type answer struct {
	Text       string `json:"text"`
	Buttons    string `json:"buttons"`
	IsForDiary bool   `json:"isForDiary"`
}

type note struct {
	Mood int    `json:"mood"`
	Text string `json:"text"`
}

type habit struct {
	ID          string   `json:"id"`
	Title       string   `json:"title"`
	FullGoal    string   `json:"fullGoal"`
	MinimumGoal string   `json:"minimumGoal"`
	Status      string   `json:"status"`
	IsRisky     bool     `json:"isRisky"`
	Counter     *counter `json:"counter"`
}

type counter struct {
	Step   int `json:"step"`
	Amount int `json:"amount"`
	Target int `json:"target"`
}

type reminder struct {
	ChatID  int64  `json:"chatId,string"`
	Kind    string `json:"kind"`
	HabitID string `json:"habitId"`
	Hour    int    `json:"hour"`
	Text    string `json:"text"`
	Day     day    `json:"day"`
}

// trackerError — отказ трекера, который можно показать человеку.
type trackerError struct {
	Code    int
	Message string
}

func (e *trackerError) Error() string { return e.Message }

var errUnavailable = &trackerError{Message: "Трекер сейчас не отвечает, попробуй позже"}

// tracker — клиент трекера. Секрет доказывает, что запрос от бота, а номер чата — от кого он.
type tracker struct {
	client *http.Client
	base   string
	secret string
}

func (t *tracker) day(ctx context.Context, chatID int64) (day, error) {
	var today day
	err := t.call(ctx, chatID, http.MethodGet, "/telegram/day", nil, &today)
	return today, err
}

func (t *tracker) mark(ctx context.Context, chatID int64, habitID, date, level string) error {
	return t.call(ctx, chatID, http.MethodPut, entryPath(habitID, date), map[string]string{"level": level}, nil)
}

func (t *tracker) unmark(ctx context.Context, chatID int64, habitID, date string) error {
	return t.call(ctx, chatID, http.MethodDelete, entryPath(habitID, date), nil, nil)
}

func (t *tracker) setAmount(ctx context.Context, chatID int64, habitID, date string, amount int) error {
	return t.call(ctx, chatID, http.MethodPut, entryPath(habitID, date)+"/amount", map[string]int{"amount": amount}, nil)
}

func (t *tracker) saveNote(ctx context.Context, chatID int64, date string, n note) error {
	return t.call(ctx, chatID, http.MethodPut, "/notes/"+url.PathEscape(date), n, nil)
}

func (t *tracker) say(ctx context.Context, chatID int64, text string) (answer, error) {
	return t.talk(ctx, chatID, "say", map[string]string{"text": text})
}

func (t *tracker) skip(ctx context.Context, chatID int64) (answer, error) {
	return t.talk(ctx, chatID, "skip", nil)
}

func (t *tracker) startDialog(ctx context.Context, chatID int64, name string) (answer, error) {
	return t.talk(ctx, chatID, "dialog", map[string]string{"dialog": name})
}

func (t *tracker) addMoment(ctx context.Context, chatID int64, kind string) (answer, error) {
	return t.talk(ctx, chatID, "moments", map[string]string{"kind": kind})
}

func (t *tracker) talk(ctx context.Context, chatID int64, path string, input any) (answer, error) {
	var reply answer
	err := t.call(ctx, chatID, http.MethodPost, "/support/"+path, input, &reply)
	return reply, err
}

// hasProfile узнаёт, познакомились ли мы уже.
func (t *tracker) hasProfile(ctx context.Context, chatID int64) (bool, error) {
	var view struct {
		Profile json.RawMessage `json:"profile"`
	}
	err := t.call(ctx, chatID, http.MethodGet, "/support", nil, &view)
	return len(view.Profile) > 0 && string(view.Profile) != "null", err
}

func (t *tracker) forget(ctx context.Context, chatID int64) error {
	return t.call(ctx, chatID, http.MethodDelete, "/support", nil, nil)
}

func (t *tracker) snooze(ctx context.Context, chatID int64) error {
	return t.call(ctx, chatID, http.MethodPost, "/telegram/snooze", nil, nil)
}

func (t *tracker) configure(ctx context.Context, chatID int64, setting string, value bool) error {
	return t.call(ctx, chatID, http.MethodPut, "/telegram", map[string]bool{setting: value}, nil)
}

func (t *tracker) connect(ctx context.Context, chatID int64, code string) error {
	return t.call(ctx, 0, http.MethodPost, "/bot/link", map[string]string{"code": code, "chatId": id(chatID)}, nil)
}

func (t *tracker) disconnect(ctx context.Context, chatID int64) error {
	return t.call(ctx, chatID, http.MethodDelete, "/telegram", nil, nil)
}

func (t *tracker) reminders(ctx context.Context, botName string) ([]reminder, error) {
	var due []reminder
	err := t.call(ctx, 0, http.MethodPost, "/bot/reminders", map[string]string{"botName": botName}, &due)
	return due, err
}

func (t *tracker) call(ctx context.Context, chatID int64, method, path string, input, result any) error {
	// Собеседник думает дольше обычного запроса.
	timeout := requestTimeout
	if strings.HasPrefix(path, "/support/") {
		timeout = talkTimeout
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	var body io.Reader
	if input != nil {
		data, err := json.Marshal(input)
		if err != nil {
			return err
		}
		body = bytes.NewReader(data)
	}
	request, err := http.NewRequestWithContext(ctx, method, t.base+"/api"+path, body)
	if err != nil {
		return err
	}
	request.Header.Set("X-Bot-Secret", t.secret)
	if chatID != 0 {
		request.Header.Set("X-Telegram-Chat", id(chatID))
	}
	if input != nil {
		request.Header.Set("Content-Type", "application/json")
	}
	response, err := t.client.Do(request)
	if err != nil {
		return errors.Join(errUnavailable, err)
	}
	defer response.Body.Close()

	if response.StatusCode >= http.StatusBadRequest {
		return readRefusal(response)
	}
	if result == nil {
		return nil
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, maxAnswerBytes)).Decode(result); err != nil {
		return fmt.Errorf("непонятный ответ трекера на %s: %w", path, err)
	}
	return nil
}

func readRefusal(response *http.Response) error {
	var refusal struct {
		Message string `json:"message"`
	}
	err := json.NewDecoder(io.LimitReader(response.Body, maxAnswerBytes)).Decode(&refusal)
	if err != nil || response.StatusCode >= http.StatusInternalServerError || refusal.Message == "" {
		return &trackerError{response.StatusCode, errUnavailable.Message}
	}
	return &trackerError{response.StatusCode, refusal.Message}
}

// Части адреса приходят из нажатой кнопки, поэтому лишние знаки в них обезвреживаем.
func entryPath(habitID, date string) string {
	return "/habits/" + url.PathEscape(habitID) + "/entries/" + url.PathEscape(date)
}
