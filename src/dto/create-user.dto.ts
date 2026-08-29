import { z } from 'zod';

/**
 * Схема створення користувача — валідація ДЗ #7, переписана з декораторів
 * class-validator на Zod 4. Ті самі правила: email коректний, name від 2
 * символів, age (необов'язковий) — ціле 0..150.
 *
 * `.strict()` забороняє зайві поля (аналог `whitelist + forbidNonWhitelisted`).
 */
export const CreateUserSchema = z
  .object({
    email: z.string().email('email має бути коректною поштою'),
    name: z.string().min(2, 'name має містити щонайменше 2 символи'),
    age: z
      .int('age має бути цілим числом')
      .min(0, 'age не може бути від\'ємним')
      .max(150, 'age завеликий')
      .optional(),
  })
  .strict();

/** Тип DTO виводиться зі схеми — жодного дублювання полів руками. */
export type CreateUserDto = z.infer<typeof CreateUserSchema>;
