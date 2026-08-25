import { ExecutionContext, MiniInterceptor } from '../interfaces';
import { RequestContext } from '../context/request-context';

/** Куди писати рядок логу. За замовчуванням `console.log`; у тестах підміняємо. */
export type LogSink = (line: string) => void;

/**
 * Interceptor, що міряє тривалість обробки. Класична форма «обгортки»:
 *   1. фіксуємо час **до** виклику;
 *   2. `await next()` — усередині відпрацюють pipe і сам обробник;
 *   3. рахуємо різницю й пишемо рядок **після**.
 *
 * Рядок виглядає як `GET /users/1 — 12.30 ms`, а перед ним — requestId, узятий
 * зі сховища (демонструє, що логер дістає id без параметра). Формат навмисно
 * містить число + `ms`, щоб його ловив `grep -E "[0-9]+(\.[0-9]+)? ?ms"`.
 */
export class LoggingInterceptor implements MiniInterceptor {
  constructor(private readonly log: LogSink = console.log) {}

  async intercept(ctx: ExecutionContext, next: () => Promise<unknown>): Promise<unknown> {
    const startedAt = process.hrtime.bigint();

    try {
      return await next();
    } finally {
      const elapsedNs = process.hrtime.bigint() - startedAt;
      const ms = Number(elapsedNs) / 1_000_000;
      const id = RequestContext.get()?.requestId ?? '-';
      this.log(`[${id}] ${ctx.method} ${ctx.path} — ${ms.toFixed(2)} ms`);
    }
  }
}
