/** Логистическая регрессия: по признакам дня предсказывает вероятность от 0 до 1. */

export interface Sample {
  features: number[];
  /** 1 — событие случилось, 0 — нет. */
  label: 0 | 1;
}

const ITERATIONS = 400;
const LEARNING_RATE = 0.5;
/** Не даёт весам уйти далеко от исходных, чтобы модель не заучивала случайности. */
const REGULARIZATION = 0.01;

export function predict(weights: number[], features: number[]): number {
  const score = features.reduce(
    (sum, value, index) => sum + value * (weights[index] ?? 0),
    0,
  );
  return 1 / (1 + Math.exp(-score));
}

/** Начинает с исходных весов и поправляет их по примерам. */
export function train(samples: Sample[], initialWeights: number[]): number[] {
  let weights = initialWeights;

  for (let iteration = 0; iteration < ITERATIONS; iteration += 1) {
    const gradient = weights.map(() => 0);
    for (const { features, label } of samples) {
      const error = predict(weights, features) - label;
      features.forEach((value, index) => {
        gradient[index]! += (error * value) / samples.length;
      });
    }
    weights = weights.map((weight, index) => {
      const pull = REGULARIZATION * (weight - initialWeights[index]!);
      return weight - LEARNING_RATE * (gradient[index]! + pull);
    });
  }

  return weights;
}

/** Средняя ошибка прогноза: чем меньше, тем точнее. */
export function logLoss(
  samples: Sample[],
  predictSample: (sample: Sample) => number,
): number {
  const total = samples.reduce((sum, sample) => {
    const probability = Math.min(Math.max(predictSample(sample), 0.01), 0.99);
    return sum - Math.log(sample.label ? probability : 1 - probability);
  }, 0);
  return total / samples.length;
}
