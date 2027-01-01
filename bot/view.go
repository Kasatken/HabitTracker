package main

import (
	"fmt"
	"html"
	"strconv"
	"strings"
	"time"
)

const (
	barLength = 10
	// Подпись к картинке ограничена 1024 знаками, поэтому длинный список сворачиваем.
	maxLines  = 10
	maxRows   = 10
	dangerous = "danger"
	success   = "success"
	primary   = "primary"
)

const (
	diaryQuestion  = "Как прошёл день?"
	forgetQuestion = "Стереть всё личное? Анкета, отметки о тяге и переписка исчезнут навсегда. Привычки и дневник останутся."
	// В уведомлении видно только это, без подробностей.
	checkInQuestion = "Как ты?"
	maxWorkLines    = 4
)

const strangerText = "Этот чат пока не знаком с трекером. Открой трекер, внизу экрана «Сегодня» нажми «Telegram-бот» и перейди по ссылке."

const helpText = `<b>Что я умею</b>

/today — твой день с кнопками отметок
/work — что сделано по данным GitHub и других сервисов
/diary — записать день: что понравилось и что нет
/talk — поговорить о личном, отметить «Тянет»
/forget — стереть всё личное
/settings — мягкий или строгий тон, отключение

О делах напоминаю не чаще двух раз в день, вечером спрашиваю о дне, а перед трудным часом пишу «Как ты?».`

var (
	weekdays = [...]string{"Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"}
	months   = [...]string{"января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"}
	// Те же пять настроений, что и на сайте.
	moods = [...]string{"😣", "😴", "🙂", "😊", "🤩"}
)

func dayCard(d day, undoID string) card {
	return card{face: faceOf(d), text: headline(d) + "\n\n" + remark(d) + list(d) + workSummary(d), rows: dayRows(d, undoID)}
}

// workSummary — начало работы за день под списком дел. Целиком её показывает /work.
func workSummary(d day) string {
	if len(d.Work) == 0 {
		return ""
	}
	return "\n" + html.EscapeString(strings.Join(d.Work[:min(len(d.Work), maxWorkLines)], "\n"))
}

func workText(d day) string {
	if len(d.Work) == 0 {
		return "Пока пусто. Коннекторы включаются в трекере: внизу экрана «Сегодня» нажми «Коннекторы»."
	}
	return "<b>Работа за день</b>\n\n" + html.EscapeString(strings.Join(d.Work, "\n"))
}

// reminderText — сообщения без картинки. Пусто, если нужна карточка дня.
func reminderText(r reminder) (string, [][]button) {
	switch r.Kind {
	case "DIARY":
		return diaryQuestion, [][]button{moodRow(r.Day.Date)}
	case "CHECK_IN":
		return checkInQuestion, answerRows("MOMENT")
	case "FOLLOW_UP":
		return "Прошло десять минут. Как сейчас?", [][]button{{
			{Text: "Отпустило", Data: "c:CALM", Style: success}, {Text: "Ещё тянет", Data: "c:URGE"},
		}, {{Text: "Сорвался", Data: "c:LAPSE"}}}
	case "SUPPORT_WEEK":
		return html.EscapeString(r.Text), nil
	}
	return "", nil
}

// answerRows рисует кнопки, которые попросил трекер.
func answerRows(kind string) [][]button {
	skip := []button{{Text: "Пропустить", Data: "k"}}
	switch kind {
	case "SKIP":
		return [][]button{skip}
	case "HOURS":
		return [][]button{
			{{Text: "Утро, 9:00", Data: "q:9"}, {Text: "День, 15:00", Data: "q:15"}},
			{{Text: "Вечер, 20:00", Data: "q:20"}, {Text: "Поздно, 23:00", Data: "q:23"}},
			{{Text: "Ночь, 1:00", Data: "q:1"}, skip[0]},
		}
	case "MOMENT":
		return [][]button{
			{{Text: "Держусь", Data: "c:CALM", Style: success}, {Text: "Тянет", Data: "c:URGE", Style: primary}},
			{{Text: "Сорвался", Data: "c:LAPSE"}},
		}
	case "URGE":
		return [][]button{{{Text: "Отпустило", Data: "c:CALM", Style: success}, {Text: "Сорвался", Data: "c:LAPSE"}}}
	}
	return nil
}

func momentLabel(kind string) string {
	switch kind {
	case "CALM":
		return "Держусь"
	case "URGE":
		return "Тянет"
	}
	return "Сорвался"
}

func reminderCard(r reminder) card {
	rows := dayRows(r.Day, "")
	if r.Kind != "SNOOZE" {
		rows = append(rows, []button{{Text: "Напомнить через час", Data: "z"}})
	}
	return card{face: faceOf(r.Day), text: nudge(r) + "\n\n" + headline(r.Day) + "\n\n" + list(r.Day), rows: rows}
}

func welcomeCard() card {
	return card{
		face: "proud",
		text: "<b>Готово, мы на связи</b>\n\nО делах пишу не чаще двух раз в день. /diary откроет дневник, /talk — разговор о личном, который видишь только ты.",
		rows: [][]button{{{Text: "Показать мой день", Data: "t", Style: primary}}},
	}
}

func goodbyeCard() card {
	return card{face: "frozen", text: "Отключился. Больше не пишу. Вернуть меня можно в трекере."}
}

func settingsCard(d day) card {
	soft, strict := button{Text: "Мягкий", Data: "s:0"}, button{Text: "Строгий", Data: "s:1"}
	chosen := &soft
	if d.IsStrict {
		chosen = &strict
	}
	chosen.Text, chosen.Style = "✓ "+chosen.Text, success
	return card{
		face: faceOf(d),
		text: "<b>Как с тобой разговаривать?</b>\n\nМягкий поддержит. Строгий поспорит с отговоркой, но не с тобой.",
		rows: [][]button{
			{soft, strict},
			{{Text: "К моему дню", Data: "t"}},
			{{Text: "Отключить бота", Data: "x", Style: dangerous}},
		},
	}
}

func headline(d day) string {
	date, err := time.Parse(time.DateOnly, d.Date)
	if err != nil {
		return ""
	}
	title := fmt.Sprintf("<b>%s, %d %s</b>", weekdays[date.Weekday()], date.Day(), months[date.Month()-1])
	if d.Total == 0 {
		return title
	}
	filled := d.Closed * barLength / d.Total
	bar := strings.Repeat("▰", filled) + strings.Repeat("▱", barLength-filled)
	return fmt.Sprintf("%s\n%s  <b>%d</b> из %d · %s", title, bar, d.Closed, d.Total, plural(d.Points, "очко", "очка", "очков"))
}

// remark — короткая фраза о том, как идёт день.
func remark(d day) string {
	switch {
	case d.IsPaused:
		return "День на паузе, ничего не сорвётся.\n\n"
	case d.Total == 0:
		return "Сегодня ничего не запланировано."
	case d.Closed == d.Total:
		return "День закрыт. Отдыхай!\n\n"
	case d.IsHardDay:
		return "Тяжёлый день: сегодня считается только минимум.\n\n"
	}
	return ""
}

func list(d day) string {
	var text strings.Builder
	for i, h := range d.Habits {
		if i == maxLines {
			fmt.Fprintf(&text, "и ещё %d\n", len(d.Habits)-maxLines)
			break
		}
		title := html.EscapeString(h.Title)
		switch {
		case h.Status == "FULL":
			fmt.Fprintf(&text, "● <s>%s</s>\n", title)
		case h.Counter != nil:
			fmt.Fprintf(&text, "%s %s · %d из %d\n", sign(h), title, h.Counter.Amount, h.Counter.Target)
		case h.Status == "MINIMUM":
			fmt.Fprintf(&text, "%s %s · минимум есть\n", sign(h), title)
		case d.IsHardDay:
			fmt.Fprintf(&text, "○ %s · %s\n", title, html.EscapeString(h.MinimumGoal))
		default:
			fmt.Fprintf(&text, "○ %s · %s\n", title, html.EscapeString(h.FullGoal))
		}
	}
	return text.String()
}

func sign(h habit) string {
	if h.Status == "MINIMUM" {
		return "◐"
	}
	return "○"
}

func dayRows(d day, undoID string) [][]button {
	rows := [][]button{}
	isOver := d.Closed == d.Total || d.IsPaused
	if !d.IsPaused {
		for _, h := range d.Habits {
			if len(rows) == maxRows {
				break
			}
			if row := habitRow(h, d); row != nil {
				rows = append(rows, row)
			}
		}
	}
	for _, h := range d.Habits {
		if h.ID == undoID && h.Status != "" {
			rows = append(rows, []button{{Text: "↺ Вернуть «" + h.Title + "»", Data: "u:" + h.ID + ":" + d.Date}})
		}
	}
	if isOver && d.Total > 0 && d.Note == nil {
		rows = append(rows, moodRow(d.Date))
	}
	switch {
	case isOver:
	case d.IsHardDay:
		rows = append(rows, []button{{Text: "Полегчало", Data: "h:0"}})
	default:
		rows = append(rows, []button{{Text: "Тяжёлый день", Data: "h:1"}})
	}
	return rows
}

// habitRow — кнопки одного дела. У сделанного полностью их нет.
func habitRow(h habit, d day) []button {
	target := ":" + h.ID + ":" + d.Date
	if h.Status == "FULL" {
		return nil
	}
	if h.Counter != nil {
		return []button{
			{Text: "−", Data: "d" + target},
			{Text: h.Title + " +" + strconv.Itoa(h.Counter.Step), Data: "a" + target, Style: success},
		}
	}
	full := button{Text: h.Title, Data: "f" + target, Style: success}
	if h.Status == "MINIMUM" {
		if d.IsHardDay {
			return nil
		}
		full.Text = h.Title + ": до полного"
		return []button{full}
	}
	minimum := button{Text: h.MinimumGoal, Data: "n" + target}
	switch {
	case d.IsHardDay:
		minimum.Text, minimum.Style = h.Title+": "+h.MinimumGoal, success
		return []button{minimum}
	case h.IsRisky:
		// Рискованное дело проще начать с малого.
		minimum.Text, minimum.Style = h.Title+": "+h.MinimumGoal, success
		full.Text, full.Style = h.FullGoal, ""
		return []button{minimum, full}
	}
	return []button{full, minimum}
}

func moodRow(date string) []button {
	row := make([]button, len(moods))
	for i, face := range moods {
		row[i] = button{Text: face, Data: "m:" + strconv.Itoa(i+1) + ":" + date}
	}
	return row
}

func moodFace(mood int) string {
	if mood < 1 || mood > len(moods) {
		return ""
	}
	return moods[mood-1]
}

// faceOf выбирает питомца так же, как сайт.
func faceOf(d day) string {
	switch {
	case d.IsPaused:
		return "frozen"
	case d.Total == 0:
		return "started"
	case d.Closed == d.Total:
		return "proud"
	case d.IsHardDay:
		return "sad"
	case d.Closed == 0:
		return "asleep"
	case d.Closed*2 >= d.Total:
		return "happy"
	}
	return "started"
}

func hardDayToast(isHard bool) string {
	if isHard {
		return "Принято. Сегодня хватит минимума"
	}
	return "Отлично, возвращаю полный день"
}

// plural склоняет слово после числа: 1 очко, 2 очка, 5 очков.
func plural(n int, one, few, many string) string {
	word := many
	switch last := n % 10; {
	case n%100 >= 11 && n%100 <= 14:
	case last == 1:
		word = one
	case last >= 2 && last <= 4:
		word = few
	}
	return strconv.Itoa(n) + " " + word
}
