import { Constructor } from './container';

/**
 * Зріз запиту, який мандрує крізь увесь цикл. Кожен етап (middleware, guard,
 * interceptor, pipe, filter) отримує один і той самий об'єкт і читає з нього те,
 * що йому треба — метод, шлях, заголовки, path/query-параметри та який саме
 * обробник збираються викликати. Аналог `ExecutionContext` у NestJS, але без
 * прив'язки до платформи.
 */
export interface ExecutionContext {
  /** HTTP-метод запиту. */
  readonly method: string;
  /** Шлях запиту (pathname без query). */
  readonly path: string;
  /** Сирий URL, як прийшов. */
  readonly url: string;
  /** Заголовки запиту (у нижньому регістрі, як їх віддає node:http). */
  readonly headers: Record<string, string | string[] | undefined>;
  /** Розпарсені path-параметри (`/users/:id` -> `{ id: '1' }`). */
  readonly params: Record<string, string>;
  /** Query-рядок запиту. */
  readonly query: URLSearchParams;
  /** Клас контролера, чий метод збираються викликати (якщо маршрут знайдено). */
  readonly controller?: Constructor;
  /** Ім'я методу-обробника. */
  readonly handlerName?: string | symbol;
  /** Зручний доступ до одного заголовка (регістронезалежно). */
  getHeader(name: string): string | undefined;
}

/**
 * Middleware — найширший, найзовнішній етап. Виконується найпершим, ще до
 * guard, і може «зупинити» запит, кинувши помилку (її підхопить фільтр).
 */
export interface Middleware {
  use(ctx: ExecutionContext): void | Promise<void>;
}

/**
 * Guard відповідає на єдине питання — **пускати чи ні** — до всього іншого й
 * до валідації. `false` означає 403, і обробник не викликається. Guard не бачить
 * і не може змінити відповідь: це його головна відмінність від interceptor.
 */
export interface CanActivate {
  canActivate(ctx: ExecutionContext): boolean | Promise<boolean>;
}

/**
 * Interceptor обгортає виклик обробника: код **до**, потім `next()`, потім код
 * **після**. На відміну від guard він бачить і вхід, і вихід і може змінити
 * результат. `next()` під капотом запускає pipe + сам обробник.
 */
export interface MiniInterceptor {
  intercept(ctx: ExecutionContext, next: () => Promise<unknown>): Promise<unknown>;
}

/** Метадані аргументу, який pipe трансформує (тип із design:paramtypes тощо). */
export interface ArgumentMetadata {
  readonly type: 'body' | 'param' | 'query';
  readonly name?: string;
  readonly metatype?: unknown;
}

/**
 * Pipe трансформує/валідує один аргумент безпосередньо перед передачею в
 * обробник. Кидає помилку (напр. ValidationError) — її підхопить фільтр.
 */
export interface PipeTransform<In = unknown, Out = unknown> {
  transform(value: In, metadata: ArgumentMetadata): Out | Promise<Out>;
}

/** Результат роботи фільтра: готова HTTP-відповідь. */
export interface HttpResponseShape {
  readonly status: number;
  readonly body: unknown;
}

/** Exception filter: остання ланка, мапить будь-яку помилку в HTTP-відповідь. */
export interface ExceptionFilterContract {
  catch(err: unknown, ctx: ExecutionContext): HttpResponseShape;
}
