package main

import (
	"fmt"
	"html"
	"strings"
	"time"
)

// Слова напоминаний. Строгий тон спорит с отговоркой, а не с человеком: после
// срыва важнее вернуть чувство, что всё в твоих руках, чем отругать себя.
// {дело}, {час} и {минимум} подставляются, {осталось} — «3 дела».

var usualHourSoft = []string{
	"К {час} «{дело}» у тебя обычно уже позади. Начать можно с малого: {минимум}.",
	"Самое время: «{дело}». Если сил немного, хватит и минимума: {минимум}.",
	"«{дело}» ждёт. Первый шаг маленький: {минимум}.",
}

var usualHourStrict = []string{
	"{час}, а «{дело}» всё ещё ждёт. «Потом» не существует, есть «{минимум}» прямо сейчас.",
	"«Нет настроения» — слабый аргумент. «{дело}»: {минимум}, и вопрос закрыт.",
	"Отговорка засчитана, день нет. «{дело}»: {минимум}. Поехали.",
}

var eveningSoft = []string{
	"День ещё можно спасти. Осталось {осталось}, и минимума хватит на каждое.",
	"Вечер, осталось {осталось}. Выбери самое лёгкое и сделай только минимум.",
	"Не обязательно идеально, достаточно минимума. Осталось {осталось}.",
}

var eveningStrict = []string{
	"Устал? Верю. Осталось {осталось}. Минимум займёт меньше, чем спор со мной.",
	"Завтра скажешь себе спасибо. Осталось {осталось}, хватит минимума.",
	"«Начну с понедельника» уже было. Осталось {осталось}, начни с одного.",
}

var afterMiss = []string{
	"Вчера мимо, и это уже прошло. Сегодня хватит минимума.",
	"Один пропуск ничего не ломает. Ломает второй подряд, а его сегодня не будет.",
}

// nudge подбирает слова. Каждый день они другие, но в течение дня не меняются.
func nudge(r reminder) string {
	turn := 0
	if date, err := time.Parse(time.DateOnly, r.Day.Date); err == nil {
		turn = date.YearDay()
	}
	pick := func(phrases []string) string { return phrases[turn%len(phrases)] }
	left := plural(r.Day.Total-r.Day.Closed, "дело", "дела", "дел")

	for _, h := range r.Day.Habits {
		if r.Kind == "USUAL_HOUR" && h.ID == r.HabitID {
			phrases := usualHourSoft
			if r.Day.IsStrict {
				phrases = usualHourStrict
			}
			return fill(pick(phrases), "{дело}", h.Title, "{час}", fmt.Sprintf("%d:00", r.Hour), "{минимум}", h.MinimumGoal)
		}
	}
	switch {
	case r.Kind == "SNOOZE":
		return fill("Час прошёл, как договаривались. Осталось {осталось}.", "{осталось}", left)
	case r.Day.HasMissedYesterday:
		return pick(afterMiss)
	case r.Day.IsStrict && !r.Day.IsHardDay:
		return fill(pick(eveningStrict), "{осталось}", left)
	}
	return fill(pick(eveningSoft), "{осталось}", left)
}

func fill(phrase string, pairs ...string) string {
	for i := 1; i < len(pairs); i += 2 {
		pairs[i] = html.EscapeString(pairs[i])
	}
	return strings.NewReplacer(pairs...).Replace(phrase)
}
