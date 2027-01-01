package main

import (
	"regexp"
	"strings"
	"testing"
	"unicode/utf8"
)

var tags = regexp.MustCompile(`<[^>]+>`)

func sampleDay() day {
	return day{Date: "2026-03-02", Closed: 1, Total: 3, Points: 10, Habits: []habit{
		{ID: "a", Title: "Зарядка", FullGoal: "20 минут", MinimumGoal: "5 приседаний", Status: "FULL"},
		{ID: "b", Title: "Чтение & письмо", FullGoal: "20 страниц", MinimumGoal: "1 страница"},
		{ID: "c", Title: "Вода", Counter: &counter{Step: 1, Amount: 3, Target: 8}},
	}}
}

func TestWorkInCard(t *testing.T) {
	d := sampleDay()
	d.Work = []string{"GitHub: 5 коммитов", "Код: 2 ч", "Сон: 7 ч", "Шаги: 8 000 шагов", "Todoist: 4 задачи"}
	text := dayCard(d, "").text
	if !strings.HasSuffix(text, "\nGitHub: 5 коммитов\nКод: 2 ч\nСон: 7 ч\nШаги: 8 000 шагов") {
		t.Errorf("карточка: %s", text)
	}
	if !strings.Contains(workText(d), "Todoist") {
		t.Error("в полном списке нет последней строки")
	}
}

func TestDayCard(t *testing.T) {
	got := dayCard(sampleDay(), "a")
	want := "<b>Понедельник, 2 марта</b>\n▰▰▰▱▱▱▱▱▱▱  <b>1</b> из 3 · 10 очков\n\n" +
		"● <s>Зарядка</s>\n○ Чтение &amp; письмо · 20 страниц\n○ Вода · 3 из 8\n"
	if got.text != want {
		t.Errorf("получили\n%s\nждали\n%s", got.text, want)
	}
	var labels []string
	for _, row := range got.rows {
		for _, b := range row {
			labels = append(labels, b.Text)
		}
	}
	if joined := strings.Join(labels, "|"); joined != "Чтение & письмо|1 страница|−|Вода +1|↺ Вернуть «Зарядка»|Тяжёлый день" {
		t.Errorf("кнопки: %s", joined)
	}
}

func TestFaces(t *testing.T) {
	tests := map[string]struct {
		change func(*day)
		want   string
	}{
		"ничего не сделано": {func(d *day) { d.Closed = 0 }, "asleep"},
		"начало":            {func(*day) {}, "started"},
		"больше половины":   {func(d *day) { d.Closed = 2 }, "happy"},
		"всё":               {func(d *day) { d.Closed = 3 }, "proud"},
		"пауза":             {func(d *day) { d.IsPaused = true }, "frozen"},
		"тяжёлый день":      {func(d *day) { d.IsHardDay = true }, "sad"},
		"свободный день":    {func(d *day) { d.Closed, d.Total = 0, 0 }, "started"},
	}
	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			d := sampleDay()
			test.change(&d)
			if got := dayCard(d, "").face; got != test.want {
				t.Errorf("получили %s, ждали %s", got, test.want)
			}
		})
	}
}

// Самый длинный день, какой разрешает трекер, должен пройти в ограничения Telegram.
func TestTelegramLimits(t *testing.T) {
	d := day{Date: "2026-12-30", Total: 50}
	for range 50 {
		d.Habits = append(d.Habits, habit{
			ID: testHabit, Title: strings.Repeat("Щ", 40), FullGoal: strings.Repeat("Щ", 24), MinimumGoal: strings.Repeat("Щ", 24),
		})
	}
	for _, isStrict := range []bool{false, true} {
		d.IsStrict = isStrict
		for _, kind := range []string{"USUAL_HOUR", "EVENING", "SNOOZE"} {
			c := reminderCard(reminder{Kind: kind, HabitID: testHabit, Hour: 11, Day: d})
			if length := utf8.RuneCountInString(tags.ReplaceAllString(c.text, "")); length > 1024 {
				t.Errorf("%s: подпись %d знаков", kind, length)
			}
			for _, row := range c.rows {
				for _, b := range row {
					if len(b.Data) > 64 {
						t.Errorf("данные кнопки длиннее 64 байт: %s", b.Data)
					}
				}
			}
			if strings.ContainsAny(c.text, "{}") {
				t.Errorf("%s: не всё подставлено: %s", kind, c.text)
			}
		}
	}
}

func TestPlural(t *testing.T) {
	for n, want := range map[int]string{1: "1 дело", 3: "3 дела", 5: "5 дел", 11: "11 дел", 21: "21 дело", 112: "112 дел"} {
		if got := plural(n, "дело", "дела", "дел"); got != want {
			t.Errorf("получили %q, ждали %q", got, want)
		}
	}
}

func BenchmarkDayCard(b *testing.B) {
	d := sampleDay()
	for b.Loop() {
		c := dayCard(d, "a")
		_ = keyboard(c.rows)
	}
}
