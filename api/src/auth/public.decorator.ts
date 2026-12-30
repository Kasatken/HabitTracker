import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/** Открывает маршрут без входа. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
