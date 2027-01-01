import { type BrowserContext, expect, type Page, test } from '@playwright/test';

/** Помечает заставку просмотренной, чтобы она не мешала остальным сценариям. */
async function skipIntro(context: BrowserContext) {
  await context.addInitScript(() =>
    localStorage.setItem('last-intro', new Date().toLocaleDateString('sv-SE')),
  );
}

test.beforeEach(async ({ context }, info) => {
  // Так Tailscale сообщает, кто открыл сайт. У каждого теста свой пользователь.
  await context.setExtraHTTPHeaders({
    'tailscale-user-login': `${info.testId}@example.com`,
  });
  if (!info.title.includes('заставка')) await skipIntro(context);
});

test('заставка идёт раз в день и пропускается нажатием', async ({ page }) => {
  await page.goto('/');
  const splash = page.getByRole('button', { name: 'Пропустить заставку' });
  await expect(splash).toBeVisible();
  await expect(page.getByText('Знакомство')).toBeVisible();

  await splash.click();
  await expect(splash).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Выбери первую привычку')).toBeVisible();
  await expect(splash).toHaveCount(0);
});

test('форма выезжает ровно, без прыжка к полю', async ({ page }) => {
  await page.goto('/');
  // Рывок появлялся, когда браузер прокручивал окно к элементу с фокусом.
  const largestJump = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const startedAt = performance.now();
        let largest = 0;
        function check() {
          const dialog = document.querySelector('dialog');
          largest = Math.max(largest, dialog?.scrollTop ?? 0);
          if (performance.now() - startedAt < 1000)
            requestAnimationFrame(check);
          else resolve(largest);
        }
        check();
      }),
  );
  await page.getByRole('link', { name: 'Новая привычка' }).click();

  await expect(
    page.getByRole('dialog', { name: 'Новая привычка' }),
  ).toBeVisible();
  expect(await largestJump).toBe(0);
});

test('новичок создаёт привычку из шаблона и закрывает день минимумом', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Математика' }).click();
  await page.getByRole('button', { name: 'Создать' }).click();

  await page.getByRole('button', { name: /минимум: 1 задача/ }).click();
  await expect(page.getByRole('status')).toContainText([
    'Математика: отмечено на минимум. Закрыто 1 из 1',
  ]);

  await page.reload();
  const done = page.getByRole('button', { name: /минимум: 1 задача/ });
  await expect(done).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: /полностью: 45 минут/ }).click();
  await expect(page.getByRole('status')).toContainText([
    'Математика: отмечено полностью. Закрыто 1 из 1',
  ]);
});

test('архив можно отменить, а окно закрыть кнопкой «Назад»', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Чтение' }).click();
  await page.getByRole('button', { name: 'Создать' }).click();

  const card = page.getByRole('link', { name: /^Чтение/ });
  await card.click();
  await expect(page.getByRole('dialog', { name: 'Чтение' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card).toBeFocused();

  await card.click();
  await page.getByRole('button', { name: 'В архив' }).click();
  await expect(page.getByText('Выбери первую привычку')).toBeVisible();
  await page.getByRole('link', { name: 'Архив: 1 привычка' }).click();
  await page.getByRole('button', { name: 'Вернуть «Чтение»' }).click();
  await expect(page.getByText('Архив пуст')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(card).toBeVisible();
});

test('без данных трекер ничего не выдумывает', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Прогулка' }).click();
  await page.getByRole('button', { name: 'Создать' }).click();

  await page.getByRole('link', { name: 'Паузы: 0 жетонов' }).click();
  await expect(page.getByText('Жетонов пока нет.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Болею' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Аналитика' }).click();
  await expect(
    page.getByText('График появится, когда накопится пара дней.'),
  ).toBeVisible();

  await page.getByRole('link', { name: 'Паттерны' }).click();
  await expect(
    page.getByText('Пока присматриваюсь. Находки появятся сами'),
  ).toBeVisible();
  await expect(page.getByText('Карта решений')).toHaveCount(0);
});

test('при ошибке сервера отметка возвращается назад с объяснением', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Прогулка' }).click();
  await page.getByRole('button', { name: 'Создать' }).click();
  await page.route('**/entries/**', (route) =>
    route.fulfill({ status: 500, json: { message: 'Сервер споткнулся' } }),
  );

  const button = page.getByRole('button', { name: /полностью: 8000 шагов/ });
  await button.click();

  await expect(page.getByText('Сервер споткнулся')).toBeVisible();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('при смене раздела меню и страница не прыгают', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Чтение' }).click();
  await page.getByRole('button', { name: 'Создать' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.addStyleTag({ content: 'main { min-height: 3000px }' });
  await page.evaluate(() => window.scrollTo(0, 600));

  // Подложка вкладки должна ехать только вбок, а уходящая страница стоять на месте.
  const heights = page.evaluate(
    () =>
      new Promise<{ marker: number[]; page: number[] }>((resolve) => {
        const startedAt = performance.now();
        const seen = { marker: new Set<number>(), page: new Set<number>() };
        const topOf = (selector: string) =>
          Math.round(
            document.querySelector(selector)!.getBoundingClientRect().top,
          );
        function check() {
          seen.marker.add(topOf('nav [class*="activeTab"]'));
          if (document.querySelectorAll('main').length === 2)
            seen.page.add(topOf('main'));
          // Смотрим после отрисовки: до неё браузер ещё может всё поправить.
          if (performance.now() - startedAt < 1000)
            requestAnimationFrame(() => setTimeout(check));
          else resolve({ marker: [...seen.marker], page: [...seen.page] });
        }
        check();
      }),
  );
  await page.getByRole('link', { name: 'Аналитика' }).click();

  const { marker, page: leaving } = await heights;
  expect(marker).toHaveLength(1);
  expect(leaving).toEqual([-600]);
});

test('второе нажатие на «Закрыть» не уводит с раздела', async ({ page }) => {
  await page.goto('/insights');
  await page.getByRole('link', { name: 'Сегодня' }).click();
  await page.getByRole('link', { name: 'Новая привычка' }).click();
  await page.getByRole('button', { name: 'Закрыть' }).evaluate(
    (button: HTMLButtonElement) =>
      new Promise<void>((resolve) => {
        window.addEventListener('popstate', () => {
          setTimeout(() => resolve(button.click()));
        });
        button.click();
      }),
  );

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page).toHaveURL('/');
});

test('форма открывается поверх раздела, и ошибка в ней видна', async ({
  page,
}) => {
  await page.goto('/insights');
  await page.getByRole('link', { name: 'Новая привычка' }).click();
  await expect(page.locator('main h1')).toHaveText('Аналитика');

  await page.route('**/api/habits', (route) => route.abort());
  await page.getByLabel('Название').fill('Зарядка');
  await page.getByLabel('Полностью').fill('20 минут');
  await page.getByLabel('Минимум').fill('1 минута');
  await page.getByRole('button', { name: 'Создать' }).click();
  await expect(page.locator(':popover-open')).toHaveText(
    'Нет связи с сервером. Проверь Tailscale.',
  );
});

/** Создаёт привычку из шаблона и ждёт, пока уедет окно. */
async function createFromTemplate(page: Page, name: string) {
  await page.goto('/');
  await page.getByRole('link', { name }).click();
  await page.getByRole('button', { name: 'Создать' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('счётчик сам закрывает день, а список это помнит', async ({ page }) => {
  await createFromTemplate(page, 'Вода');
  const add = page.getByRole('button', { name: 'Добавить 1' });
  await add.click();
  await add.click();
  await expect(page.getByRole('status')).toContainText([
    'Вода: сделано 2. Закрыто 1 из 1',
  ]);

  await page.getByRole('button', { name: 'Показать списком' }).click();
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Показать карточками' }),
  ).toBeVisible();
  await expect(page.getByRole('group', { name: 'Вода' })).toContainText('2');
});

test('таймер переживает перезагрузку и сам отмечает привычку', async ({
  page,
}) => {
  await createFromTemplate(page, 'Математика');
  await page.getByRole('button', { name: /^Таймер: Математика/ }).click();
  await expect(page.getByRole('timer')).toHaveText(/^4[45]:/);

  // Будто телефон пролежал в кармане почти до конца.
  await page.evaluate(() => {
    const timer = JSON.parse(localStorage.getItem('timer')!);
    timer.doneMs = timer.fullMs - 1500;
    localStorage.setItem('timer', JSON.stringify(timer));
  });
  await page.reload();
  await expect(page.getByText('Математика: 45 минут, готово')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /полностью: 45 минут/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('удаление из архива спрашивает подтверждение', async ({ page }) => {
  await createFromTemplate(page, 'Чтение');
  await page.getByRole('link', { name: /^Чтение/ }).click();
  await page.getByRole('button', { name: 'В архив' }).click();
  await page.getByRole('link', { name: 'Архив: 1 привычка' }).click();

  await page.getByRole('button', { name: 'Удалить «Чтение» навсегда' }).click();
  await page.getByRole('button', { name: 'Нет' }).click();
  await page.getByRole('button', { name: 'Удалить «Чтение» навсегда' }).click();
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await expect(page.getByText('Архив пуст')).toBeVisible();
});

test('настроение дня попадает в дневник', async ({ page }) => {
  await createFromTemplate(page, 'Чтение');
  await page.getByRole('button', { name: 'Хорошо' }).click();
  await page.getByText('Понравилось, не понравилось, завтра').click();
  await page.getByLabel('Что понравилось').fill('Прочитал две главы');
  await page.getByRole('button', { name: 'Сохранить' }).click();

  await page.getByRole('link', { name: 'Аналитика' }).click();
  await expect(page.getByText('Прочитал две главы')).toBeVisible();
});

test('раздел помнит, где остановились', async ({ page }) => {
  await createFromTemplate(page, 'Чтение');
  await page.addStyleTag({ content: 'main { min-height: 3000px }' });
  await page.evaluate(() => window.scrollTo(0, 700));
  const scrollTop = () => page.evaluate(() => Math.round(window.scrollY));

  await page.getByRole('link', { name: 'Аналитика' }).click();
  await expect.poll(scrollTop).toBe(0);
  const today = page.getByRole('link', { name: 'Сегодня' });
  await today.click();
  await expect.poll(scrollTop).toBe(700);
  await today.click();
  await expect.poll(scrollTop).toBe(0);
});

test('созданная из другого раздела привычка сразу видна', async ({ page }) => {
  await createFromTemplate(page, 'Чтение');
  await page.getByRole('link', { name: 'Паттерны' }).click();
  await page.getByRole('link', { name: 'Новая привычка' }).click();
  await page.getByLabel('Название').fill('Зарядка');
  await page.getByLabel('Полностью').fill('20 минут');
  await page.getByLabel('Минимум').fill('1 минута');
  await page.getByRole('button', { name: 'Создать' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('link', { name: /^Зарядка/ })).toBeInViewport();
});

test('чат с ботом подключается по ссылке и отключается', async ({
  page,
}, info) => {
  const askAsBot = (path: string, data: object) =>
    page.request.post(`/api/bot/${path}`, {
      headers: { 'x-bot-secret': 'secret-for-browser-tests-00000000000' },
      data,
    });
  await askAsBot('reminders', { botName: 'test_bot' });
  await createFromTemplate(page, 'Чтение');
  await page.getByRole('link', { name: 'Telegram-бот' }).click();
  await page.getByRole('button', { name: 'Подключить' }).click();

  const url = await page
    .getByRole('link', { name: /Запустить/ })
    .getAttribute('href');
  const code = new URL(url!).searchParams.get('start');
  // Дальше человек нажимает «Запустить» в Telegram, и бот сообщает трекеру чат.
  const chatId = String(Date.now()) + info.project.name.length;
  await askAsBot('link', { code, chatId });

  await page.reload();
  const strict = page.getByRole('button', { name: /Строгий/ });
  await strict.click();
  await expect(strict).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Отключить' }).click();
  await expect(page.getByRole('button', { name: 'Подключить' })).toBeVisible();
});

test('телефон присылает шаги, и счётчик заполняется сам', async ({ page }) => {
  await page.goto('/');
  const sendSteps = (steps: number) =>
    page.request.post('/api/work/phone', {
      headers: { 'x-tracker-client': 'phone', 'x-timezone': 'Europe/Moscow' },
      data: { steps },
    });
  await sendSteps(900);
  await page.goto('/habits/new');
  await page.getByLabel('Название').fill('Шаги');
  await page.getByLabel('Полностью').fill('8000 шагов');
  await page.getByLabel('Минимум').fill('1000 шагов');
  await page.getByText('Считать понемногу').click();
  await page.getByLabel('Заполнять само').selectOption('Шаги');
  await page.getByRole('button', { name: 'Создать' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await sendSteps(8123);
  await page.reload();
  await expect(page.getByText('День закрыт!! Отдыхаем')).toBeVisible();
  const work = page.getByRole('region', { name: 'Работа за день' });
  await expect(work).toContainText(/8\s123 шага/);
});

test('без нужного доступа коннектор объясняет, чего не хватает', async ({
  page,
}) => {
  await page.goto('/connectors');
  await page.getByText('Obsidian', { exact: true }).click();
  await page.getByRole('button', { name: 'Подключить' }).last().click();
  await expect(page.locator(':popover-open')).toHaveText(
    'Впиши OBSIDIAN_DIR в .env на сервере',
  );
});

test('личное сохраняется и стирается по просьбе', async ({ page }) => {
  await page.goto('/support');
  await page.getByLabel('Если потянет').fill('умываюсь холодной водой');
  await page.getByRole('button', { name: '23:00' }).click();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.goto('/support');
  await expect(page.getByLabel('Если потянет')).toHaveValue(
    'умываюсь холодной водой',
  );
  await page.getByRole('button', { name: 'Стереть всё личное' }).click();
  await page.getByRole('button', { name: 'Стереть', exact: true }).click();
  await page.goto('/support');
  await expect(page.getByLabel('Если потянет')).toHaveValue('');
});

test.describe('без сети', () => {
  test.use({ serviceWorkers: 'allow' });

  test('трекер открывается, принимает отметку и потом досылает её', async ({
    page,
    context,
  }) => {
    await createFromTemplate(page, 'Чтение');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    const button = page.getByRole('button', { name: /полностью: 20 страниц/ });
    await expect(button).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByText('Нет связи, но отмечать можно')).toBeVisible();
    await button.click();
    await expect(page.getByText('1 отметку отправлю позже')).toBeVisible();
    await page.reload();
    await expect(button).toHaveAttribute('aria-pressed', 'true');

    await context.setOffline(false);
    await page.reload();
    await expect(page.getByText('День закрыт!! Отдыхаем')).toBeVisible();
    const today = await page.request.get('/api/today', {
      headers: { 'x-timezone': 'Europe/Moscow' },
    });
    expect((await today.json()).habits[0].status).toBe('FULL');
  });
});
