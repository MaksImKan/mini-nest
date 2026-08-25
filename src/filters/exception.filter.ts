import {
  ExceptionFilterContract,
  ExecutionContext,
  HttpResponseShape,
} from '../interfaces';
import { ForbiddenError, NotFoundError } from '../errors';
import { ValidationError } from '../pipes/zod-validation.pipe';

/** Куди писати про неочікувані (500) помилки. За замовчуванням `console.error`. */
export type ErrorSink = (err: unknown, ctx: ExecutionContext) => void;

/**
 * Остання ланка циклу. Ловить **будь-яку** помилку з ланцюга (middleware, guard,
 * interceptor, pipe чи обробник) і перетворює її на HTTP-відповідь за типом:
 *
 *   NotFoundError    -> 404 з осмисленим повідомленням
 *   ForbiddenError   -> 403 (guard повернув false)
 *   ValidationError  -> 400 зі списком полів
 *   будь-що інше     -> 500 БЕЗ повідомлення й стек-трейсу назовні
 *
 * Принцип для 500: назовні йде лише загальне повідомлення. Реальну помилку
 * (з message і стеком) пишемо в лог сервера — клієнту її не видно, тож ані
 * `boom`, ані `at file.ts:42` у тіло відповіді не потрапляють.
 */
export class ExceptionFilter implements ExceptionFilterContract {
  constructor(private readonly logError: ErrorSink = defaultErrorSink) {}

  catch(err: unknown, ctx: ExecutionContext): HttpResponseShape {
    if (err instanceof ValidationError) {
      return {
        status: 400,
        body: { statusCode: 400, message: 'Помилка валідації', errors: err.errors },
      };
    }

    if (err instanceof NotFoundError) {
      return { status: 404, body: { statusCode: 404, message: err.message } };
    }

    if (err instanceof ForbiddenError) {
      return { status: 403, body: { statusCode: 403, message: err.message } };
    }

    // Усе інше — неочікуване. Деталі лишаємо в логах сервера, назовні — 500.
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
