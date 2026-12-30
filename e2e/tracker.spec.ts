import { type BrowserContext, expect, test } from '@playwright/test';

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
  await page.route('**/entries/**', (route) => route.abort());

  const button = page.getByRole('button', { name: /полностью: 8000 шагов/ });
  await button.click();

  await expect(page.getByText('Нет связи с сервером')).toBeVisible();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
});
