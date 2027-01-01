package main

import (
	"context"
	"errors"
	"html"
	"log/slog"
	"net/http"
	"runtime/debug"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	// Чаты разложены по дорожкам: внутри одного чата порядок нажатий сохраняется.
	laneCount     = 8
	laneBuffer    = 32
	handleTimeout = 2 * time.Minute
	checkPeriod   = time.Minute
	maxNoteLength = 2000
)

type bot struct {
	// owner — единственный, кому бот отвечает. 0, пока его не вписали в .env.
	owner    int64
	backups  backupFolder
	telegram *telegram
	tracker  *tracker
}

// listen получает сообщения и раздаёт их дорожкам, пока бота не выключат.
func (b *bot) listen(ctx context.Context) {
	var lanes [laneCount]chan update
	var working sync.WaitGroup
	for i := range lanes {
		lanes[i] = make(chan update, laneBuffer)
		working.Go(func() {
			for u := range lanes[i] {
				b.handle(ctx, u)
			}
		})
	}

	var offset int64
	wait := time.Second
	for ctx.Err() == nil {
		found, err := b.telegram.updates(ctx, offset, pollSeconds)
		if err != nil {
			if ctx.Err() == nil {
				slog.Warn("не получил сообщения", "ошибка", err)
			}
			sleep(ctx, wait)
			wait = min(wait*2, time.Minute)
			continue
		}
		wait = time.Second
		for _, u := range found {
			offset = u.ID + 1
			lanes[uint64(chatOf(u))%laneCount] <- u
		}
	}

	// Доделываем начатое и говорим Telegram, что всё полученное обработано.
	for _, lane := range lanes {
		close(lane)
	}
	working.Wait()
	goodbye, cancel := context.WithTimeout(context.WithoutCancel(ctx), 3*time.Second)
	defer cancel()
	if _, err := b.telegram.updates(goodbye, offset, 0); err != nil {
		slog.Warn("не подтвердил последние сообщения", "ошибка", err)
	}
}

// remind раз в минуту спрашивает трекер, кому пора написать.
func (b *bot) remind(ctx context.Context, botName string) {
	ticker := time.NewTicker(checkPeriod)
	defer ticker.Stop()
	for {
		due, err := b.tracker.reminders(ctx, botName)
		if err != nil && ctx.Err() == nil {
			slog.Warn("не узнал о напоминаниях", "ошибка", err)
		}
		for _, r := range due {
			b.sendReminder(ctx, r)
		}
		b.sendBackup(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

func (b *bot) sendReminder(ctx context.Context, r reminder) {
	if r.ChatID != b.owner {
		return
	}
	var err error
	if text, rows := reminderText(r); text != "" {
		err = b.telegram.sendText(ctx, r.ChatID, 0, text, rows)
	} else {
		err = b.telegram.sendCard(ctx, r.ChatID, reminderCard(r))
	}
	if refusal, ok := errors.AsType[*telegramError](err); ok && refusal.Code == http.StatusForbidden {
		// Человек заблокировал бота: больше не беспокоим.
		err = b.tracker.disconnect(ctx, r.ChatID)
	}
	if err != nil {
		slog.Error("не отправил напоминание", "ошибка", err)
	}
}

func (b *bot) handle(ctx context.Context, u update) {
	defer func() {
		if problem := recover(); problem != nil {
			slog.Error("сбой в обработчике", "причина", problem, "где", string(debug.Stack()))
		}
	}()
	// Начатое нажатие доводим до конца, даже если бота уже выключают.
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), handleTimeout)
	defer cancel()

	if chatID := chatOf(u); chatID != b.owner {
		b.meetStranger(ctx, u)
		return
	}
	var err error
	switch {
	case u.Callback != nil && u.Callback.Message != nil:
		err = b.press(ctx, u.Callback)
	case u.Message != nil && u.Message.Chat.Type == "private" && u.Message.Text != "":
		err = b.read(ctx, u.Message)
	}
	if err != nil {
		slog.Error("не ответил", "ошибка", err)
	}
}

// meetStranger молчит для всех, кроме хозяина, который ещё не вписал свой номер.
func (b *bot) meetStranger(ctx context.Context, u update) {
	if b.owner != 0 || u.Message == nil || u.Message.Chat.Type != "private" {
		return
	}
	text := "Твой номер: <code>" + id(u.Message.Chat.ID) + "</code>\n\nЕсли это твой бот, впиши на сервере в .env строку TELEGRAM_OWNER_ID с этим номером и перезапусти трекер. После этого я буду отвечать только тебе."
	if err := b.telegram.sendText(ctx, u.Message.Chat.ID, 0, text, nil); err != nil {
		slog.Error("не ответил", "ошибка", err)
	}
}

// read отвечает на команду, а обычный текст передаёт трекеру.
func (b *bot) read(ctx context.Context, m *message) error {
	command, argument, _ := strings.Cut(m.Text, " ")
	var err error
	switch {
	case command == "/start" && argument != "":
		if err = b.tracker.connect(ctx, m.Chat.ID, argument); err == nil {
			err = b.telegram.sendCard(ctx, m.Chat.ID, welcomeCard())
		}
	case command == "/start", command == "/today":
		err = b.showDay(ctx, m.Chat.ID)
	case command == "/settings":
		var today day
		if today, err = b.tracker.day(ctx, m.Chat.ID); err == nil {
			err = b.telegram.sendCard(ctx, m.Chat.ID, settingsCard(today))
		}
	case command == "/work":
		err = b.showWork(ctx, m.Chat.ID)
	case command == "/diary":
		err = b.openDiary(ctx, m.Chat.ID)
	case command == "/talk":
		err = b.openTalk(ctx, m.Chat.ID)
	case command == "/forget":
		err = b.telegram.sendText(ctx, m.Chat.ID, 0, forgetQuestion, [][]button{{
			{Text: "Стереть всё личное", Data: "w:1", Style: dangerous}, {Text: "Нет", Data: "w:0"},
		}})
	case strings.HasPrefix(command, "/"):
		err = b.telegram.sendText(ctx, m.Chat.ID, 0, helpText, nil)
	default:
		err = b.reply(ctx, m)
	}
	return b.explain(ctx, m.Chat.ID, err)
}

func (b *bot) showDay(ctx context.Context, chatID int64) error {
	today, err := b.tracker.day(ctx, chatID)
	if err != nil {
		return err
	}
	return b.telegram.sendCard(ctx, chatID, dayCard(today, ""))
}

// reply отвечает на обычные слова: это разговор, ответ на вопрос или запись в дневник.
func (b *bot) reply(ctx context.Context, m *message) error {
	stop := b.telegram.typing(ctx, m.Chat.ID)
	said, err := b.tracker.say(ctx, m.Chat.ID, m.Text)
	stop()
	if err != nil {
		return err
	}
	if said.IsForDiary {
		return b.writeDiary(ctx, m)
	}
	return b.show(ctx, m.Chat.ID, said)
}

func (b *bot) show(ctx context.Context, chatID int64, a answer) error {
	return b.telegram.sendText(ctx, chatID, 0, html.EscapeString(a.Text), answerRows(a.Buttons))
}

func (b *bot) showWork(ctx context.Context, chatID int64) error {
	today, err := b.tracker.day(ctx, chatID)
	if err != nil {
		return err
	}
	return b.telegram.sendText(ctx, chatID, 0, workText(today), nil)
}

// openDiary сначала спрашивает о настроении: вопросы идут после него.
func (b *bot) openDiary(ctx context.Context, chatID int64) error {
	today, err := b.tracker.day(ctx, chatID)
	if err != nil {
		return err
	}
	if today.Note == nil {
		return b.telegram.sendText(ctx, chatID, 0, diaryQuestion, [][]button{moodRow(today.Date)})
	}
	question, err := b.tracker.startDialog(ctx, chatID, "diary")
	if err != nil {
		return err
	}
	return b.show(ctx, chatID, question)
}

func (b *bot) openTalk(ctx context.Context, chatID int64) error {
	isKnown, err := b.tracker.hasProfile(ctx, chatID)
	if err != nil {
		return err
	}
	if isKnown {
		return b.show(ctx, chatID, answer{Text: "Как ты? Можно нажать, а можно просто написать.", Buttons: "MOMENT"})
	}
	question, err := b.tracker.startDialog(ctx, chatID, "intro")
	if err != nil {
		return err
	}
	return b.show(ctx, chatID, question)
}

// writeDiary дописывает заметку дня. Если настроения ещё нет, сначала спрашивает о нём.
func (b *bot) writeDiary(ctx context.Context, m *message) error {
	today, err := b.tracker.day(ctx, m.Chat.ID)
	if err != nil {
		return err
	}
	if today.Note == nil {
		return b.telegram.sendText(ctx, m.Chat.ID, m.ID, "Как день в целом? Выбери, и я запишу это в дневник.", [][]button{moodRow(today.Date)})
	}
	text := strings.TrimSpace(today.Note.Text + "\n" + m.Text)
	if left := maxNoteLength - utf8.RuneCountInString(text); left < 0 {
		return &trackerError{Message: "В дневнике на сегодня не хватает места. Лишних знаков: " + strconv.Itoa(-left)}
	}
	if err := b.tracker.saveNote(ctx, m.Chat.ID, today.Date, note{today.Note.Mood, text}); err != nil {
		return err
	}
	return b.telegram.react(ctx, m, "✍")
}

// explain показывает отказ трекера человеку, а остальные ошибки отдаёт в журнал.
func (b *bot) explain(ctx context.Context, chatID int64, err error) error {
	refusal, ok := errors.AsType[*trackerError](err)
	if !ok {
		return err
	}
	text := refusal.Message
	if refusal.Code == http.StatusUnauthorized {
		text = strangerText
	}
	return b.telegram.sendText(ctx, chatID, 0, text, nil)
}

// press выполняет нажатую кнопку и обновляет сообщение на месте.
func (b *bot) press(ctx context.Context, c *callback) error {
	m := c.Message
	action, rest, _ := strings.Cut(c.Data, ":")
	var answering sync.WaitGroup
	defer answering.Wait()
	answer := func(toast string) {
		answering.Go(func() {
			if err := b.telegram.answer(ctx, c.ID, toast); err != nil {
				slog.Warn("не ответил на нажатие", "ошибка", err)
			}
		})
	}

	// В разговоре ответом будет новое сообщение, поэтому часики снимаем сразу.
	switch action {
	case "c", "q", "k", "w":
		answer("")
		_, err := b.act(ctx, m, action, rest)
		return b.explain(ctx, m.Chat.ID, err)
	}

	done, err := b.act(ctx, m, action, rest)
	toast := done.toast
	if refusal, ok := errors.AsType[*trackerError](err); ok {
		toast = refusal.Message
	}
	// Не дожидаемся перерисовки: человек уже видит, что нажатие принято.
	answer(toast)
	if err != nil || done.isShown {
		return err
	}

	today, err := b.tracker.day(ctx, m.Chat.ID)
	if err != nil {
		return err
	}
	next := dayCard(today, done.undoID)
	if action == "s" {
		next = settingsCard(today)
	}
	return b.telegram.editCard(ctx, m, next)
}

type outcome struct {
	toast string
	// undoID — привычка, отметку которой можно тут же вернуть.
	undoID string
	// isShown — сообщение уже изменено, перерисовывать день не нужно.
	isShown bool
}

func (b *bot) act(ctx context.Context, m *message, action, rest string) (outcome, error) {
	chatID := m.Chat.ID
	first, second, _ := strings.Cut(rest, ":")
	switch action {
	case "f":
		return outcome{toast: "Сделано полностью", undoID: first}, b.tracker.mark(ctx, chatID, first, second, "FULL")
	case "n":
		return outcome{toast: "Минимум засчитан", undoID: first}, b.tracker.mark(ctx, chatID, first, second, "MINIMUM")
	case "u":
		return outcome{toast: "Вернул как было"}, b.tracker.unmark(ctx, chatID, first, second)
	case "a", "d":
		return b.count(ctx, chatID, first, second, action == "a")
	case "z":
		return outcome{toast: "Напомню через час"}, b.tracker.snooze(ctx, chatID)
	case "h":
		return outcome{toast: hardDayToast(rest == "1")}, b.tracker.configure(ctx, chatID, "isHardDay", rest == "1")
	case "s":
		return outcome{toast: "Понял"}, b.tracker.configure(ctx, chatID, "isStrict", rest == "1")
	case "m":
		return b.setMood(ctx, m, first, second)
	case "c", "q", "k":
		return b.answerQuestion(ctx, m, action, rest)
	case "w":
		text := "Хорошо, ничего не трогаю."
		if rest == "1" {
			if err := b.tracker.forget(ctx, chatID); err != nil {
				return outcome{}, err
			}
			text = "Стёр всё личное: анкету, отметки и переписку. В этом чате сообщения можно удалить вручную."
		}
		return outcome{isShown: true}, b.telegram.editText(ctx, m, text)
	case "x":
		if err := b.tracker.disconnect(ctx, chatID); err != nil {
			return outcome{}, err
		}
		return outcome{toast: "Отключил", isShown: true}, b.telegram.editCard(ctx, m, goodbyeCard())
	}
	return outcome{}, nil
}

// count прибавляет или убавляет один шаг счётчика.
func (b *bot) count(ctx context.Context, chatID int64, habitID, date string, isUp bool) (outcome, error) {
	today, err := b.tracker.day(ctx, chatID)
	if err != nil {
		return outcome{}, err
	}
	for _, h := range today.Habits {
		if h.ID != habitID || h.Counter == nil {
			continue
		}
		amount := h.Counter.Amount + h.Counter.Step
		if !isUp {
			amount = max(0, h.Counter.Amount-h.Counter.Step)
		}
		toast := strconv.Itoa(amount) + " из " + strconv.Itoa(h.Counter.Target)
		return outcome{toast: toast}, b.tracker.setAmount(ctx, chatID, habitID, date, amount)
	}
	return outcome{toast: "Этой привычки сегодня нет"}, nil
}

// setMood сохраняет настроение. Если вопрос был ответом на сообщение, его текст идёт в дневник.
func (b *bot) setMood(ctx context.Context, m *message, mood, date string) (outcome, error) {
	number, err := strconv.Atoi(mood)
	if err != nil {
		return outcome{}, err
	}
	entry := note{Mood: number}
	if m.ReplyTo == nil {
		return b.askAboutDay(ctx, m, date, entry)
	}
	entry.Text = m.ReplyTo.Text
	if err := b.tracker.saveNote(ctx, m.Chat.ID, date, entry); err != nil {
		return outcome{}, err
	}
	return outcome{toast: "Записал", isShown: true}, b.telegram.editText(ctx, m, "Записал в дневник "+moodFace(number))
}

// askAboutDay сохраняет настроение и переходит к трём вопросам о дне.
func (b *bot) askAboutDay(ctx context.Context, m *message, date string, entry note) (outcome, error) {
	if err := b.tracker.saveNote(ctx, m.Chat.ID, date, entry); err != nil {
		return outcome{}, err
	}
	question, err := b.tracker.startDialog(ctx, m.Chat.ID, "diary")
	if err != nil {
		return outcome{}, err
	}
	// Вопрос пришёл отдельным сообщением или был кнопками под карточкой дня.
	isCard := len(m.Photo) > 0
	if !isCard {
		if err := b.telegram.editText(ctx, m, "День: "+moodFace(entry.Mood)); err != nil {
			return outcome{}, err
		}
	}
	return outcome{toast: "Записал", isShown: !isCard}, b.show(ctx, m.Chat.ID, question)
}

// answerQuestion — кнопка вместо слов: пропуск вопроса, час или «Держусь», «Тянет», «Сорвался».
func (b *bot) answerQuestion(ctx context.Context, m *message, action, value string) (outcome, error) {
	var next answer
	var err error
	label := "Пропущено"
	switch action {
	case "c":
		label = momentLabel(value)
		next, err = b.tracker.addMoment(ctx, m.Chat.ID, value)
	case "q":
		label = value + ":00"
		next, err = b.tracker.say(ctx, m.Chat.ID, value)
	default:
		next, err = b.tracker.skip(ctx, m.Chat.ID)
	}
	if err != nil {
		return outcome{}, err
	}
	// Убираем кнопки у отвеченного вопроса, чтобы не нажать их второй раз.
	if err := b.telegram.editText(ctx, m, html.EscapeString(m.Text)+"\n\n<i>"+label+"</i>"); err != nil {
		slog.Warn("не убрал кнопки", "ошибка", err)
	}
	return outcome{isShown: true}, b.show(ctx, m.Chat.ID, next)
}

func chatOf(u update) int64 {
	switch {
	case u.Callback != nil && u.Callback.Message != nil:
		return u.Callback.Message.Chat.ID
	case u.Message != nil:
		return u.Message.Chat.ID
	}
	return 0
}
