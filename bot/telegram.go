package main

import (
	"bytes"
	"context"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	pollSeconds    = 50
	requestTimeout = 15 * time.Second
	maxAttempts    = 3
	maxAnswerBytes = 4 << 20
	typingPeriod   = 4 * time.Second
)

//go:embed images
var images embed.FS

type update struct {
	ID       int64     `json:"update_id"`
	Message  *message  `json:"message"`
	Callback *callback `json:"callback_query"`
}

type message struct {
	ID      int64    `json:"message_id"`
	Chat    chat     `json:"chat"`
	Text    string   `json:"text"`
	ReplyTo *message `json:"reply_to_message"`
	Photo   []struct {
		FileID string `json:"file_id"`
	} `json:"photo"`
}

type chat struct {
	ID   int64  `json:"id"`
	Type string `json:"type"`
}

type callback struct {
	ID      string   `json:"id"`
	Data    string   `json:"data"`
	Message *message `json:"message"`
}

type button struct {
	Text  string `json:"text"`
	Data  string `json:"callback_data"`
	Style string `json:"style,omitempty"`
}

// card — сообщение с питомцем: картинка, подпись и кнопки.
type card struct {
	face string
	text string
	rows [][]button
}

type telegramError struct {
	Code        int
	Description string
	RetryAfter  int
}

func (e *telegramError) Error() string {
	return fmt.Sprintf("Telegram ответил %d: %s", e.Code, e.Description)
}

// telegram — клиент Bot API. Умеет только то, что нужно этому боту.
type telegram struct {
	client *http.Client
	base   string
	// Загруженная картинка получает номер, и второй раз файл не отправляется.
	photos sync.Map
}

func newTelegram(client *http.Client, api, token string) *telegram {
	return &telegram{client: client, base: api + "/bot" + token + "/"}
}

func (t *telegram) setUp(ctx context.Context) (string, error) {
	var me struct {
		Username string `json:"username"`
	}
	if err := t.call(ctx, "getMe", nil, &me); err != nil {
		return "", err
	}
	// Пока у бота есть вебхук, сообщения по запросу не приходят.
	if err := t.call(ctx, "deleteWebhook", nil, nil); err != nil {
		return "", err
	}
	commands := `[{"command":"today","description":"Мой день"},` +
		`{"command":"work","description":"Работа за день"},` +
		`{"command":"diary","description":"Записать день в дневник"},` +
		`{"command":"talk","description":"Поговорить о личном"},` +
		`{"command":"settings","description":"Тон и отключение"},` +
		`{"command":"help","description":"Что я умею"}]`
	return me.Username, t.call(ctx, "setMyCommands", url.Values{"commands": {commands}}, nil)
}

// updates ждёт новые сообщения. Запрос висит, пока их нет, и почти ничего не стоит.
func (t *telegram) updates(ctx context.Context, offset int64, wait int) ([]update, error) {
	var found []update
	err := t.call(ctx, "getUpdates", url.Values{
		"offset":          {strconv.FormatInt(offset, 10)},
		"timeout":         {strconv.Itoa(wait)},
		"allowed_updates": {`["message","callback_query"]`},
	}, &found)
	return found, err
}

func (t *telegram) sendCard(ctx context.Context, chatID int64, c card) error {
	return t.withPhoto(ctx, c.face, func(photo string, upload *upload) (*message, error) {
		var sent message
		err := t.upload(ctx, "sendPhoto", url.Values{
			"chat_id":      {id(chatID)},
			"photo":        {photo},
			"caption":      {c.text},
			"parse_mode":   {"HTML"},
			"reply_markup": {keyboard(c.rows)},
		}, upload, &sent)
		return &sent, err
	})
}

// editCard меняет сообщение на месте. Если его уже нельзя менять, присылает новое.
func (t *telegram) editCard(ctx context.Context, m *message, c card) error {
	err := t.withPhoto(ctx, c.face, func(photo string, upload *upload) (*message, error) {
		media, err := json.Marshal(map[string]string{
			"type": "photo", "media": photo, "caption": c.text, "parse_mode": "HTML",
		})
		if err != nil {
			return nil, err
		}
		var edited message
		err = t.upload(ctx, "editMessageMedia", url.Values{
			"chat_id":      {id(m.Chat.ID)},
			"message_id":   {id(m.ID)},
			"media":        {string(media)},
			"reply_markup": {keyboard(c.rows)},
		}, upload, &edited)
		return &edited, err
	})
	refusal, ok := errors.AsType[*telegramError](err)
	switch {
	case !ok:
		return err
	case strings.Contains(refusal.Description, "not modified"):
		return nil
	case refusal.Code == http.StatusBadRequest:
		return t.sendCard(ctx, m.Chat.ID, c)
	}
	return err
}

func (t *telegram) sendText(ctx context.Context, chatID, replyTo int64, text string, rows [][]button) error {
	fields := url.Values{
		"chat_id": {id(chatID)}, "text": {text}, "parse_mode": {"HTML"}, "reply_markup": {keyboard(rows)},
	}
	if replyTo != 0 {
		fields.Set("reply_parameters", `{"message_id":`+id(replyTo)+`}`)
	}
	return t.call(ctx, "sendMessage", fields, nil)
}

func (t *telegram) editText(ctx context.Context, m *message, text string) error {
	return t.call(ctx, "editMessageText", url.Values{
		"chat_id": {id(m.Chat.ID)}, "message_id": {id(m.ID)}, "text": {text}, "parse_mode": {"HTML"},
	}, nil)
}

// sendFile отправляет файл из памяти. Используется для еженедельной копии базы.
func (t *telegram) sendFile(ctx context.Context, chatID int64, name string, data []byte, caption string) error {
	fields := url.Values{"chat_id": {id(chatID)}, "caption": {caption}, "disable_notification": {"true"}}
	return t.upload(ctx, "sendDocument", fields, &upload{field: "document", name: name, data: data}, nil)
}

// typing показывает «печатает», пока готовится ответ. Надпись живёт пять секунд, поэтому обновляем.
func (t *telegram) typing(ctx context.Context, chatID int64) (stop func()) {
	ctx, cancel := context.WithCancel(ctx)
	go func() {
		for {
			// Надпись необязательна, её ошибка разговору не мешает.
			_ = t.call(ctx, "sendChatAction", url.Values{"chat_id": {id(chatID)}, "action": {"typing"}}, nil)
			if !sleep(ctx, typingPeriod) {
				return
			}
		}
	}()
	return cancel
}

// answer снимает с кнопки часики и показывает короткую надпись.
func (t *telegram) answer(ctx context.Context, callbackID, text string) error {
	return t.call(ctx, "answerCallbackQuery", url.Values{"callback_query_id": {callbackID}, "text": {text}}, nil)
}

func (t *telegram) react(ctx context.Context, m *message, emoji string) error {
	return t.call(ctx, "setMessageReaction", url.Values{
		"chat_id": {id(m.Chat.ID)}, "message_id": {id(m.ID)},
		"reaction": {`[{"type":"emoji","emoji":"` + emoji + `"}]`},
	}, nil)
}

type upload struct {
	field string
	name  string
	data  []byte
}

// withPhoto подставляет номер уже загруженной картинки или сам файл.
func (t *telegram) withPhoto(ctx context.Context, face string, send func(string, *upload) (*message, error)) error {
	if known, ok := t.photos.Load(face); ok {
		_, err := send(known.(string), nil)
		return err
	}
	data, err := images.ReadFile("images/" + face + ".jpg")
	if err != nil {
		return fmt.Errorf("нет картинки %q: %w", face, err)
	}
	sent, err := send("attach://picture", &upload{field: "picture", name: face + ".jpg", data: data})
	if err == nil && len(sent.Photo) > 0 {
		t.photos.Store(face, sent.Photo[len(sent.Photo)-1].FileID)
	}
	return err
}

func (t *telegram) call(ctx context.Context, method string, fields url.Values, result any) error {
	return t.upload(ctx, method, fields, nil, result)
}

// upload отправляет запрос и, если Telegram просит подождать, повторяет его.
func (t *telegram) upload(ctx context.Context, method string, fields url.Values, file *upload, result any) error {
	for attempt := 1; ; attempt++ {
		err := t.send(ctx, method, fields, file, result)
		refusal, ok := errors.AsType[*telegramError](err)
		if !ok || refusal.RetryAfter == 0 || attempt == maxAttempts {
			return err
		}
		if !sleep(ctx, time.Duration(refusal.RetryAfter)*time.Second) {
			return err
		}
	}
}

func (t *telegram) send(ctx context.Context, method string, fields url.Values, file *upload, result any) error {
	timeout := requestTimeout
	if method == "getUpdates" {
		timeout += pollSeconds * time.Second
	}
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	body, contentType, err := encode(fields, file)
	if err != nil {
		return err
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodPost, t.base+method, body)
	if err != nil {
		return withoutURL(err)
	}
	request.Header.Set("Content-Type", contentType)
	response, err := t.client.Do(request)
	if err != nil {
		return fmt.Errorf("%s: %w", method, withoutURL(err))
	}
	defer response.Body.Close()

	var answer struct {
		OK          bool            `json:"ok"`
		Result      json.RawMessage `json:"result"`
		Code        int             `json:"error_code"`
		Description string          `json:"description"`
		Parameters  struct {
			RetryAfter int `json:"retry_after"`
		} `json:"parameters"`
	}
	if err := json.NewDecoder(io.LimitReader(response.Body, maxAnswerBytes)).Decode(&answer); err != nil {
		return fmt.Errorf("%s: непонятный ответ: %w", method, err)
	}
	if !answer.OK {
		return &telegramError{answer.Code, answer.Description, answer.Parameters.RetryAfter}
	}
	if result == nil {
		return nil
	}
	return json.Unmarshal(answer.Result, result)
}

func encode(fields url.Values, file *upload) (io.Reader, string, error) {
	if file == nil {
		return strings.NewReader(fields.Encode()), "application/x-www-form-urlencoded", nil
	}
	var body bytes.Buffer
	form := multipart.NewWriter(&body)
	for name := range fields {
		if err := form.WriteField(name, fields.Get(name)); err != nil {
			return nil, "", err
		}
	}
	part, err := form.CreateFormFile(file.field, file.name)
	if err != nil {
		return nil, "", err
	}
	if _, err := part.Write(file.data); err != nil {
		return nil, "", err
	}
	return &body, form.FormDataContentType(), form.Close()
}

// withoutURL убирает из ошибки адрес: в нём токен, а ошибки попадают в журнал.
func withoutURL(err error) error {
	if failed, ok := errors.AsType[*url.Error](err); ok {
		return failed.Err
	}
	return err
}

func keyboard(rows [][]button) string {
	if rows == nil {
		rows = [][]button{}
	}
	// Такие простые значения не могут не превратиться в JSON.
	markup, _ := json.Marshal(map[string]any{"inline_keyboard": rows})
	return string(markup)
}

func id(number int64) string { return strconv.FormatInt(number, 10) }
