import { z, ZodType } from 'zod';
import { ArgumentMetadata, PipeTransform } from '../interfaces';

/** Одна помилка валідації в зручному для клієнта вигляді. */
export interface FieldError {
  /** Шлях до поля, напр. `email` або `address.city`. */
  field: string;
  /** Людиночитне повідомлення від Zod. */
  message: string;
}

/**
 * Помилка валідації тіла запиту. Несе список полів із причинами (а не лише
 * перше). Фільтр віддасть це як HTTP 400.
 */
export class ValidationError extends Error {
  constructor(public readonly errors: FieldError[]) {
    super('Помилка валідації');
    this.name = 'ValidationError';
  }
}

/**
 * Валідаційний pipe на Zod 4. Замінює клас-валідаторний pipe із ДЗ #7:
 * замість декораторів полів + `plainToInstance` тут одна схема, яку pipe
 * `safeParse`-ить.
 *
 * Ключова відмінність Zod 4 від Zod 3: список помилок лежить у `error.issues`
 * (а не `error.errors`, як у більшості прикладів у мережі про третю версію).
 * Кожен issue має `path` (масив сегментів) і `message`.
 */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown, _metadata: ArgumentMetadata): T {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      const errors: FieldError[] = result.error.issues.map((issue) => ({
        field: issue.path.length ? issue.path.join('.') : '(root)',
        message: issue.message,
      }));
      throw new ValidationError(errors);
    }

    return result.data;
  }
}

/** Реекспорт `z` для зручності — щоб схеми можна було писати без окремого імпорту. */
export { z };
