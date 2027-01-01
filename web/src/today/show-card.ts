/** Прокручивает к карточке привычки и слегка её подбрасывает. */
export function showCard(habitId: string) {
  const card = document.getElementById(`habit-${habitId}`);
  card?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  card?.animate([{ scale: 1 }, { scale: 1.04 }, { scale: 1 }], {
    duration: 500,
    delay: 250,
    easing: 'ease-in-out',
  });
}
