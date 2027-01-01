import styles from './welcome-back.module.css';

/** После долгого перерыва: ни вопросов, ни рисков, только один маленький шаг. */
export function WelcomeBack({ hasStarted }: { hasStarted: boolean }) {
  return (
    <section className={styles.card}>
      <h2>{hasStarted ? 'Ты снова в деле' : 'С возвращением'}</h2>
      <p>
        {hasStarted
          ? 'Первый шаг сделан, стабильность уже растёт. Больше сегодня не обязательно.'
          : 'Всё прошлое на месте, ничего не обнулилось. Сегодня хватит одного минимума.'}
      </p>
    </section>
  );
}
