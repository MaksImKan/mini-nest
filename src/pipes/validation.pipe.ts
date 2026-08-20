import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Constructor } from '../container';

/** Одна помилка валідації в зручному для клієнта вигляді. */
export interface FieldError {
  field: string;
  /** Мапа `правило -> повідомлення`, напр. `{ isEmail: '...' }`. */
  constraints: Record<string, string>;
}

/**
 * Помилка валідації тіла запиту. Несе список полів із причинами, а не лише
 * перше поле — диспетчер віддасть це як HTTP 400.
 */
export class ValidationError extends Error {
  constructor(public readonly errors: FieldError[]) {
    super('Помилка валідації тіла запиту');
    this.name = 'ValidationError';
  }
}

/**
 * Типи, для яких валідація не має сенсу: примітиви й «сирі» об'єкти без
 * власного DTO-класу. Для них pipe пропускає значення як є.
 */
const PRIMITIVE_TYPES: unknown[] = [String, Boolean, Number, Array, Object];

/**
 * Простий валідаційний pipe.
 *
 * Головний нюанс, на якому легко втратити години: `class-validator` перевіряє
 * **екземпляри**, а не plain-об'єкти. Тому спершу `plainToInstance(Dto, value)`
 * (перетворює `{...}` на `new Dto()` з тими самими полями), і лише тоді
 * `validate(instance)`. Без першого кроку валідатор мовчки нічого не перевірить.
 */
export class ValidationPipe {
  /**
   * @param value    розпарсене тіло запиту (plain-об'єкт).
   * @param metatype очікуваний тип параметра (`design:paramtypes`).
   * @returns екземпляр DTO, якщо валідно; кидає `ValidationError`, якщо ні.
   */
  static async transform(value: unknown, metatype: unknown): Promise<unknown> {
    // Немає класу-DTO або це примітив/сирий Object — валідувати нічого.
    if (!metatype || PRIMITIVE_TYPES.includes(metatype)) {
      return value;
    }

    const Dto = metatype as Constructor;

    // 1. Робимо з plain-об'єкта справжній екземпляр DTO.
    const instance = plainToInstance(Dto, value);

    // 2. Тепер (і лише тепер) валідатор бачить декоратори полів.
    const errors = await validate(instance as object, {
      whitelist: true,
      forbidUnknownValues: true,
    });

    if (errors.length > 0) {
      throw new ValidationError(
        errors.map((e) => ({
          field: e.property,
          constraints: e.constraints ?? {},
        })),
      );
    }

    // 3. У метод піде екземпляр класу, а не сирий об'єкт.
    return instance;
  }
}
