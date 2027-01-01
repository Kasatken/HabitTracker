package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"
)

const (
	testDate  = "2026-03-02"
	testHabit = "0199f0a0-0000-7000-8000-000000000001"
)

// world — поддельные Telegram и трекер. Запоминает всё, о чём их просили.
type world struct {
	mu      sync.Mutex
	calls   []string
	day     day
	answers map[string]string // метод Telegram → готовый ответ вместо обычного
	queue   chan string       // ответы getUpdates
	said    string            // что трекер ответит на слова
	texts   []string          // тексты, которые увидел человек
}

func (w *world) record(format string, parts ...any) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.calls = append(w.calls, fmt.Sprintf(format, parts...))
}

func (w *world) seen() []string {
	w.mu.Lock()
	defer w.mu.Unlock()
	return slices.Clone(w.calls)
}

func newWorld(t *testing.T) (*world, *bot) {
	t.Helper()
	w := &world{said: `{"text":null,"buttons":"NONE","isForDiary":true}`, answers: map[string]string{}, queue: make(chan string, 8), day: day{
		Date: testDate, Total: 2, Habits: []habit{
			{ID: testHabit, Title: "Чтение", FullGoal: "20 страниц", MinimumGoal: "1 страница"},
			{ID: "water", Title: "Вода", FullGoal: "8 стаканов", MinimumGoal: "2 стакана", Counter: &counter{Step: 1, Amount: 3, Target: 8}},
		},
	}}

	tg := httptest.NewServer(http.HandlerFunc(func(out http.ResponseWriter, in *http.Request) {
		method := in.URL.Path[strings.LastIndex(in.URL.Path, "/")+1:]
		if method == "getUpdates" {
			w.record("getUpdates %s", in.FormValue("offset"))
			select {
			case found := <-w.queue:
				fmt.Fprintf(out, `{"ok":true,"result":%s}`, found)
			case <-time.After(20 * time.Millisecond):
				fmt.Fprint(out, `{"ok":true,"result":[]}`)
			case <-in.Context().Done():
			}
			return
		}
		if err := in.ParseMultipartForm(1 << 20); err != nil && err != http.ErrNotMultipart {
			t.Errorf("непонятная форма: %v", err)
		}
		if method == "sendChatAction" {
			return
		}
		if text := in.FormValue("text"); text != "" && method != "answerCallbackQuery" {
			w.mu.Lock()
			w.texts = append(w.texts, text)
			w.mu.Unlock()
		}
		source := "номер"
		if in.MultipartForm != nil && len(in.MultipartForm.File["picture"]) == 1 {
			source = "файл"
		}
		w.record("%s %s", method, source)
		w.mu.Lock()
		answer := w.answers[method]
		delete(w.answers, method)
		w.mu.Unlock()
		if answer == "" {
			answer = `{"ok":true,"result":{"message_id":7,"photo":[{"file_id":"small"},{"file_id":"big"}]}}`
		}
		fmt.Fprint(out, answer)
	}))
	api := httptest.NewServer(http.HandlerFunc(func(out http.ResponseWriter, in *http.Request) {
		body, _ := io.ReadAll(in.Body)
		w.record("%s %s %s", in.Method, strings.TrimPrefix(in.URL.EscapedPath(), "/api"), body)
		switch {
		case in.Header.Get("X-Bot-Secret") != "secret":
			out.WriteHeader(http.StatusForbidden)
		case in.Header.Get("X-Telegram-Chat") == "404":
			out.WriteHeader(http.StatusUnauthorized)
			fmt.Fprint(out, `{"message":"Чат не подключён"}`)
		case in.Method == http.MethodPost && strings.HasPrefix(in.URL.Path, "/api/support/"):
			fmt.Fprint(out, w.said)
		case in.URL.Path == "/api/telegram/day":
			w.mu.Lock()
			defer w.mu.Unlock()
			if err := json.NewEncoder(out).Encode(w.day); err != nil {
				t.Error(err)
			}
		default:
			out.WriteHeader(http.StatusNoContent)
		}
	}))
	t.Cleanup(func() { tg.Close(); api.Close() })
	client := &http.Client{}
	return w, &bot{
		telegram: newTelegram(client, tg.URL, "12345:token"),
		tracker:  &tracker{client: client, base: api.URL, secret: "secret"},
		owner:    1,
	}
}

func privateMessage(chatID int64, text string) *message {
	return &message{ID: 5, Chat: chat{ID: chatID, Type: "private"}, Text: text}
}

func TestMessages(t *testing.T) {
	withMood := func(w *world) { w.day.Note = &note{Mood: 4, Text: "Утро"} }
	tests := map[string]struct {
		prepare func(*world)
		chatID  int64
		text    string
		want    []string
	}{
		"ссылка подключает чат": {text: "/start code", want: []string{
			`POST /bot/link {"chatId":"1","code":"code"}`, "sendPhoto файл",
		}},
		"команда показывает день": {text: "/today", want: []string{"GET /telegram/day ", "sendPhoto файл"}},
		"незнакомый чат получает подсказку": {chatID: 404, text: "/today", want: []string{
			"GET /telegram/day ", "sendMessage номер",
		}},
		"первая заметка спрашивает настроение": {text: "Хороший день", want: []string{
			`POST /support/say {"text":"Хороший день"}`, "GET /telegram/day ", "sendMessage номер",
		}},
		"следующая дописывается в дневник": {prepare: withMood, text: "Вечер", want: []string{
			`POST /support/say {"text":"Вечер"}`, "GET /telegram/day ", `PUT /notes/2026-03-02 {"mood":4,"text":"Утро\nВечер"}`, "setMessageReaction номер",
		}},
		"слишком длинная заметка не теряется молча": {prepare: withMood, text: strings.Repeat("я", maxNoteLength), want: []string{
			`POST /support/say {"text":"` + strings.Repeat("я", maxNoteLength) + `"}`, "GET /telegram/day ", "sendMessage номер",
		}},
	}
	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			w, b := newWorld(t)
			if test.prepare != nil {
				test.prepare(w)
			}
			b.owner = max(test.chatID, 1)
			b.handle(t.Context(), update{Message: privateMessage(b.owner, test.text)})
			if got := w.seen(); !slices.Equal(got, test.want) {
				t.Errorf("получили %q, ждали %q", got, test.want)
			}
		})
	}
}

func TestButtons(t *testing.T) {
	tests := map[string]struct{ data, want string }{
		"полностью":   {"f:" + testHabit + ":" + testDate, `PUT /habits/` + testHabit + `/entries/2026-03-02 {"level":"FULL"}`},
		"минимум":     {"n:" + testHabit + ":" + testDate, `PUT /habits/` + testHabit + `/entries/2026-03-02 {"level":"MINIMUM"}`},
		"вернуть":     {"u:" + testHabit + ":" + testDate, `DELETE /habits/` + testHabit + `/entries/2026-03-02 `},
		"прибавить":   {"a:water:" + testDate, `PUT /habits/water/entries/2026-03-02/amount {"amount":4}`},
		"убавить":     {"d:water:" + testDate, `PUT /habits/water/entries/2026-03-02/amount {"amount":2}`},
		"через час":   {"z", "POST /telegram/snooze "},
		"тяжело":      {"h:1", `PUT /telegram {"isHardDay":true}`},
		"строгий тон": {"s:1", `PUT /telegram {"isStrict":true}`},
		"подделка":    {"f:../../bot/link:x", `PUT /habits/..%2F..%2Fbot%2Flink/entries/x {"level":"FULL"}`},
	}
	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			w, b := newWorld(t)
			b.handle(t.Context(), update{Callback: &callback{ID: "1", Data: test.data, Message: privateMessage(1, "")}})
			got := w.seen()
			if !slices.Contains(got, test.want) {
				t.Errorf("в запросах %q нет %q", got, test.want)
			}
			for _, method := range []string{"answerCallbackQuery номер", "editMessageMedia файл"} {
				if !slices.Contains(got, method) {
					t.Errorf("в запросах %q нет %q", got, method)
				}
			}
		})
	}
}

func TestMoodAnswerKeepsText(t *testing.T) {
	w, b := newWorld(t)
	question := privateMessage(1, "Как день?")
	question.ReplyTo = privateMessage(1, "Сходил в горы")
	b.handle(t.Context(), update{Callback: &callback{ID: "1", Data: "m:5:" + testDate, Message: question}})
	if want := `PUT /notes/2026-03-02 {"mood":5,"text":"Сходил в горы"}`; !slices.Contains(w.seen(), want) {
		t.Errorf("в запросах %q нет %q", w.seen(), want)
	}
}

func TestOnlyOwnerIsHeard(t *testing.T) {
	press := update{Callback: &callback{ID: "1", Data: "h:1", Message: privateMessage(2, "")}}
	w, b := newWorld(t)
	b.handle(t.Context(), update{Message: privateMessage(2, "/start code")})
	b.handle(t.Context(), update{Message: privateMessage(2, "Привет")})
	b.handle(t.Context(), press)
	b.sendReminder(t.Context(), reminder{ChatID: 2, Kind: "EVENING", Day: w.day})
	if got := w.seen(); len(got) != 0 {
		t.Errorf("чужому ответили: %q", got)
	}

	// Пока номер хозяина не вписан, бот только подсказывает его и ничего не делает.
	b.owner = 0
	b.handle(t.Context(), update{Message: privateMessage(2, "/start code")})
	b.handle(t.Context(), press)
	if got := w.seen(); !slices.Equal(got, []string{"sendMessage номер"}) || !strings.Contains(w.texts[0], "<code>2</code>") {
		t.Errorf("получили %q, %q", got, w.texts)
	}
}

func TestTalk(t *testing.T) {
	w, b := newWorld(t)
	w.said = `{"text":"Слышу <тебя>","buttons":"URGE","isForDiary":false}`
	b.handle(t.Context(), update{Message: privateMessage(1, "Тянет")})
	question := privateMessage(1, "Как ты?")
	for _, data := range []string{"c:URGE", "k", "q:22"} {
		b.handle(t.Context(), update{Callback: &callback{ID: "1", Data: data, Message: question}})
	}
	for _, want := range []string{
		`POST /support/say {"text":"Тянет"}`, `POST /support/moments {"kind":"URGE"}`,
		"POST /support/skip ", `POST /support/say {"text":"22"}`,
	} {
		if !slices.Contains(w.seen(), want) {
			t.Errorf("в запросах %q нет %q", w.seen(), want)
		}
	}
	want := []string{"Слышу &lt;тебя&gt;", "Как ты?\n\n<i>Тянет</i>", "Слышу &lt;тебя&gt;"}
	if !slices.Equal(w.texts[:3], want) {
		t.Errorf("получили %q, ждали %q", w.texts[:3], want)
	}
}

func TestMoodLeadsToQuestions(t *testing.T) {
	w, b := newWorld(t)
	w.said = `{"text":"Что понравилось?","buttons":"SKIP","isForDiary":false}`
	b.handle(t.Context(), update{Callback: &callback{ID: "1", Data: "m:4:" + testDate, Message: privateMessage(1, diaryQuestion)}})
	for _, want := range []string{`PUT /notes/2026-03-02 {"mood":4,"text":""}`, `POST /support/dialog {"dialog":"diary"}`} {
		if !slices.Contains(w.seen(), want) {
			t.Errorf("в запросах %q нет %q", w.seen(), want)
		}
	}
	if want := []string{"День: 😊", "Что понравилось?"}; !slices.Equal(w.texts, want) {
		t.Errorf("получили %q, ждали %q", w.texts, want)
	}
}

func TestQuietReminders(t *testing.T) {
	w, b := newWorld(t)
	for _, kind := range []string{"DIARY", "CHECK_IN", "FOLLOW_UP"} {
		b.sendReminder(t.Context(), reminder{ChatID: 1, Kind: kind, Day: w.day})
	}
	// По уведомлению на заблокированном экране нельзя понять, о чём речь.
	want := []string{"Как прошёл день?", "Как ты?", "Прошло десять минут. Как сейчас?"}
	if !slices.Equal(w.texts, want) {
		t.Errorf("получили %q, ждали %q", w.texts, want)
	}
}

func TestBackupIsSentOnceOnSunday(t *testing.T) {
	folder := t.TempDir()
	sunday := time.Date(2026, 3, 1, 4, 0, 0, 0, time.Local)
	save := func(name string, changedAt time.Time) {
		path := filepath.Join(folder, name)
		if err := os.WriteFile(path, []byte("шифр"), 0o600); err != nil {
			t.Fatal(err)
		}
		if err := os.Chtimes(path, changedAt, changedAt); err != nil {
			t.Fatal(err)
		}
	}
	w, b := newWorld(t)
	b.backups = backupFolder{path: folder, sentAt: sunday.Add(-time.Hour)}

	save("tracker-2026-02-28.sql.gz.enc", sunday.Add(-24*time.Hour))
	b.sendBackup(t.Context())
	save("tracker-2026-03-01.sql.gz.enc", sunday)
	b.sendBackup(t.Context())
	b.sendBackup(t.Context())
	save("tracker-2026-03-02.sql.gz.enc", sunday.Add(24*time.Hour))
	b.sendBackup(t.Context())
	if got := w.seen(); !slices.Equal(got, []string{"sendDocument номер"}) {
		t.Errorf("получили %q, ждали одну копию", got)
	}
}

func TestPhotoIsUploadedOnce(t *testing.T) {
	w, b := newWorld(t)
	for range 2 {
		if err := b.telegram.sendCard(t.Context(), 1, card{face: "proud"}); err != nil {
			t.Fatal(err)
		}
	}
	if got, want := w.seen(), []string{"sendPhoto файл", "sendPhoto номер"}; !slices.Equal(got, want) {
		t.Errorf("получили %q, ждали %q", got, want)
	}
}

func TestTelegramRefusals(t *testing.T) {
	tests := map[string]struct {
		answer string
		want   []string
	}{
		"ничего не изменилось": {
			`{"ok":false,"error_code":400,"description":"Bad Request: message is not modified"}`,
			[]string{"editMessageMedia файл"},
		},
		"сообщение удалено": {
			`{"ok":false,"error_code":400,"description":"Bad Request: message to edit not found"}`,
			[]string{"editMessageMedia файл", "sendPhoto файл"},
		},
		"слишком часто": {
			`{"ok":false,"error_code":429,"description":"Too Many Requests","parameters":{"retry_after":1}}`,
			[]string{"editMessageMedia файл", "editMessageMedia файл"},
		},
	}
	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			w, b := newWorld(t)
			w.answers["editMessageMedia"] = test.answer
			if err := b.telegram.editCard(t.Context(), privateMessage(1, ""), card{face: "sad"}); err != nil {
				t.Fatal(err)
			}
			if got := w.seen(); !slices.Equal(got, test.want) {
				t.Errorf("получили %q, ждали %q", got, test.want)
			}
		})
	}
}

func TestBlockedBotLetsGo(t *testing.T) {
	w, b := newWorld(t)
	w.answers["sendPhoto"] = `{"ok":false,"error_code":403,"description":"Forbidden: bot was blocked by the user"}`
	b.sendReminder(t.Context(), reminder{ChatID: 1, Kind: "EVENING", Day: w.day})
	if want := "DELETE /telegram "; !slices.Contains(w.seen(), want) {
		t.Errorf("в запросах %q нет %q", w.seen(), want)
	}
}

func TestErrorsHideToken(t *testing.T) {
	broken := newTelegram(&http.Client{}, "http://127.0.0.1:1", "12345:token")
	_, err := broken.setUp(t.Context())
	if err == nil || strings.Contains(err.Error(), "token") {
		t.Errorf("токен виден в ошибке: %v", err)
	}
}

func TestListenKeepsOrderAndConfirms(t *testing.T) {
	w, b := newWorld(t)
	ctx, stop := context.WithCancel(t.Context())
	var updates []string
	for i, action := range []string{"f", "u", "n"} {
		updates = append(updates, fmt.Sprintf(
			`{"update_id":%d,"callback_query":{"id":"1","data":"%s:%s:%s","message":{"message_id":5,"chat":{"id":1,"type":"private"}}}}`,
			10+i, action, testHabit, testDate))
	}
	w.queue <- "[" + strings.Join(updates, ",") + "]"

	finished := make(chan struct{})
	go func() { b.listen(ctx); close(finished) }()
	time.Sleep(100 * time.Millisecond)
	stop()
	<-finished

	var marks []string
	for _, call := range w.seen() {
		if strings.Contains(call, "/entries/") {
			marks = append(marks, strings.Fields(call)[0]+call[strings.LastIndex(call, " "):])
		}
	}
	if want := []string{`PUT {"level":"FULL"}`, "DELETE ", `PUT {"level":"MINIMUM"}`}; !slices.Equal(marks, want) {
		t.Errorf("порядок нажатий %q, ждали %q", marks, want)
	}
	if last := w.seen()[len(w.seen())-1]; last != "getUpdates 13" {
		t.Errorf("последний запрос %q, ждали подтверждение", last)
	}
}
