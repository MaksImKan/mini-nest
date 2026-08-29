import {
  ExceptionFilterContract,
  ExecutionContext,
  HttpResponseShape,
} from '../interfaces';
import { ForbiddenError, NotFoundError } from '../errors';
import { ValidationError } from '../pipes/zod-validation.pipe';

/** Куди писати про неочікувані (500) помилки. За замовчуванням — `console.error`. */
export type ErrorSink = (err: unknown, ctx: ExecutionContext) => void;

/** Конструктор помилки конкретного типу. */
type ErrorClass<E extends Error = Error> = new (...args: any[]) => E;

/** Як перетворити помилку цього типу на HTTP-відповідь. */
type ErrorHandler<E extends Error = Error> = (err: E) => HttpResponseShape;

/**
 * Остання ланка циклу. Ловить **будь-яку** помилку з ланцюга (middleware, guard,
 * interceptor, pipe чи обробник) і перетворює її на HTTP-відповідь за типом.
 *
 * Замість сходів `instanceof` — мапа `конструктор помилки -> відповідь`. Додати
 * новий тип помилки = дописати один рядок у мапу; жодних нових гілок `if`.
 * Порядок у мапі = порядок перевірки (найспецифічніше зверху), тож підкласи
 * теж ловляться коректно через `instanceof`.
 *
 *   NotFoundError    -> 404 з осмисленим повідомленням
 *   ForbiddenError   -> 403 (guard повернув false)
 *   ValidationError  -> 400 зі списком полів
 *   будь-що інше     -> 500 БЕЗ повідомлення й стек-трейсу назовні
 */
export class ExceptionFilter implements ExceptionFilterContract {
  /** Мапа типів помилок у відповіді. Один запис — один тип. */
  private readonly handlers = new Map<ErrorClass, ErrorHandler>([
    [
      ValidationError,
      (err) => ({
        status: 400,
        body: { statusCode: 400, message: 'Помилка валідації', errors: (err as ValidationError).errors },
      }),
    ],
    [
      NotFoundError,
      (err) => ({ status: 404, body: { statusCode: 404, message: err.message } }),
    ],
    [
      ForbiddenError,
      (err) => ({ status: 403, body: { statusCode: 403, message: err.message } }),
    ],
  ]);

  constructor(private readonly logError: ErrorSink = defaultErrorSink) {}

  catch(err: unknown, ctx: ExecutionContext): HttpResponseShape {
    if (err instanceof Error) {
      for (const [ErrorType, handler] of this.handlers) {
        if (err instanceof ErrorType) {
          return handler(err);
        }
      }
    }

    // Немає збігу в мапі — неочікуване. Деталі лишаємо в логах сервера,
    // назовні — лише 500 без message і стек-трейсу.
    this.logError(err, ctx);
    return {
      status: 500,
      body: { statusCode: 500, message: 'Внутрішня помилка сервера' },
    };
  }
}

/** Логер за замовчуванням: повна помилка в stderr, клієнту з неї нічого не тече. */
function defaultErrorSink(err: unknown, ctx: ExecutionContext): void {
  console.error(`[500] ${ctx.method} ${ctx.path}`, err);
}
