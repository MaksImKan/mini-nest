import 'reflect-metadata';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { Container, Constructor } from './container';
import { CompiledRoute, buildRoutes, matchRoute } from './router';
import { ParamMetadata } from './decorators/params';
import {
  CanActivate,
  ExceptionFilterContract,
  ExecutionContext,
  Middleware,
  MiniInterceptor,
} from './interfaces';
import {
  REQUEST_ID_HEADER,
  RequestContext,
  resolveRequestId,
} from './context/request-context';
import { ExceptionFilter } from './filters/exception.filter';
import { ForbiddenError, NotFoundError } from './errors';
import { ValidationError } from './pipes/zod-validation.pipe';
import { getRouteGuards, getRouteInterceptors } from './decorators/use';

/**
 * Компоненти циклу, які добудовуються поверх диспетчера. Усі — списки, тож
 * порядок передбачуваний: middleware й guard виконуються по черзі, interceptor'и
 * вкладаються один в один (перший — найзовнішній).
 */
export interface ApplicationOptions {
  middlewares?: Middleware[];
  guards?: CanActivate[];
  interceptors?: MiniInterceptor[];
  /** Фільтр помилок; за замовчуванням — стандартний `ExceptionFilter`. */
  filter?: ExceptionFilterContract;
}

/**
 * HTTP-шар поверх `node:http` з повним життєвим циклом запиту в стилі NestJS:
 *
 *   Middleware → Guard → Interceptor(before) → Pipe → Handler
 *                     → Interceptor(after) → Exception Filter
 *
 * Увесь цикл виконується всередині `RequestContext.run(...)`, тож requestId зі
 * сховища доступний будь-якому коду нижче — включно з обробником помилок. Жодних
 * веб-фреймворків: маршрутизація, порядок етапів і обробка помилок — усе наше.
 */
export class Application {
  private readonly routes: CompiledRoute[];
  private readonly middlewares: Middleware[];
  private readonly guards: CanActivate[];
  private readonly interceptors: MiniInterceptor[];
  private readonly filter: ExceptionFilterContract;

  constructor(
    private readonly container: Container,
    controllers: Constructor[],
    options: ApplicationOptions = {},
  ) {
    this.routes = buildRoutes(controllers);
    this.middlewares = options.middlewares ?? [];
    this.guards = options.guards ?? [];
    this.interceptors = options.interceptors ?? [];
    this.filter = options.filter ?? new ExceptionFilter();
  }

  /** Створює (але не запускає) `http.Server` з нашим обробником. */
  createServer(): http.Server {
    return http.createServer((req, res) => {
      // Навіть якщо щось піде не так до входу в цикл — не лишаємо запит висіти.
      this.handle(req, res).catch((err) => this.lastResort(res, err));
    });
  }

  /** Піднімає сервер і повертає фактичний порт (зручно для тестів із портом 0). */
  async listen(port = 0): Promise<{ server: http.Server; port: number }> {
    const server = this.createServer();
    await new Promise<void>((resolve) => server.listen(port, resolve));
    const actualPort = (server.address() as AddressInfo).port;
    return { server, port: actualPort };
  }

  /**
   * Один запит = один прогін циклу. Найперше — визначаємо requestId (із заголовка
   * або новий) і обгортаємо ВЕСЬ обробник у `RequestContext.run`. Далі етапи
   * йдуть строго по порядку, а найзовнішній try/catch віддає будь-яку помилку
   * (з будь-якого етапу, включно з interceptor) у exception-фільтр.
   */
  private handle(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const requestId = resolveRequestId(req.headers[REQUEST_ID_HEADER]);

    return RequestContext.run({ requestId }, async () => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const method = req.method ?? 'GET';

      // Контекст спершу без маршруту; після матчингу пересоберемо з params/route.
      let ctx = this.makeContext(req, method, url, {});

      try {
        // 1. MIDDLEWARE — найширший, найзовнішній етап. Може кинути й зупинити запит.
        for (const middleware of this.middlewares) {
          await middleware.use(ctx);
        }

        // Маршрут: немає збігу -> доменна NotFoundError -> фільтр віддасть 404.
        const match = matchRoute(this.routes, method, url.pathname);
        if (!match) {
          throw new NotFoundError(`Маршрут ${method} ${url.pathname} не знайдено`);
        }
        const { route, pathParams } = match;
        ctx = this.makeContext(req, method, url, pathParams, route.controller, route.handlerName);

        // Ефективні guard'и/interceptor'и цього маршруту = глобальні (з опцій) +
        // прив'язані декораторами @UseGuards/@UseInterceptors на контролері/методі.
        const guards = [...this.guards, ...getRouteGuards(route.controller, route.handlerName)];
        const interceptors = [
          ...this.interceptors,
          ...getRouteInterceptors(route.controller, route.handlerName),
        ];

        // 2. GUARD — до обробника й до валідації. false -> 403, обробник не викликається.
        for (const guard of guards) {
          const allowed = await guard.canActivate(ctx);
          if (!allowed) {
            throw new ForbiddenError('Доступ заборонено: не пройдено guard');
          }
        }

        // 3. INTERCEPTOR (before) → 4. PIPE → 5. HANDLER → INTERCEPTOR (after).
        // Interceptor'и обгортають усе, що всередині next(): читання тіла, pipe,
        // виклик обробника. Тому pipe і handler виконуються ПІСЛЯ interceptor:before.
        const result = await this.runInterceptors(interceptors, ctx, async () => {
          const needsBody = method !== 'GET' && hasBodyParam(route.params);
          const body = needsBody ? await readJsonBody(req) : undefined;

          const args = await this.buildArguments(route, {
            body,
            pathParams,
            query: url.searchParams,
          });

          const instance = this.container.resolve<Record<string | symbol, Function>>(
            route.controller,
          );
          return instance[route.handlerName](...args);
        });

        const status = method === 'POST' ? 201 : 200;
        this.send(res, status, result);
      } catch (err) {
        // 6. EXCEPTION FILTER — остання ланка. Ловить усе, включно з тим, що
        //    кинув interceptor чи pipe, і мапить у HTTP-відповідь.
        const { status, body } = this.filter.catch(err, ctx);
        this.send(res, status, body);
      }
    });
  }

  /** Складає interceptor'и в ланцюг навколо `handler` (перший — найзовнішній). */
  private runInterceptors(
    interceptors: MiniInterceptor[],
    ctx: ExecutionContext,
    handler: () => Promise<unknown>,
  ): Promise<unknown> {
    const chain = interceptors.reduceRight<() => Promise<unknown>>(
      (next, interceptor) => () => interceptor.intercept(ctx, next),
      handler,
    );
    return chain();
  }

  /**
   * Будує масив аргументів методу за мапою `індекс -> джерело`, застосовуючи
   * pipe там, де він заданий (напр. `@Body(new ZodValidationPipe(...))`).
   */
  private async buildArguments(
    route: CompiledRoute,
    ctx: { body: unknown; pathParams: Record<string, string>; query: URLSearchParams },
  ): Promise<unknown[]> {
    const paramTypes: unknown[] =
      Reflect.getMetadata(
        'design:paramtypes',
        route.controller.prototype,
        route.handlerName,
      ) ?? [];

    const argCount = Math.max(
      paramTypes.length,
      ...[...route.params.keys()].map((i) => i + 1),
      0,
    );

    const args: unknown[] = new Array(argCount).fill(undefined);

    for (const [index, meta] of route.params) {
      args[index] = await this.resolveArgument(meta, paramTypes[index], ctx);
    }

    return args;
  }

  private async resolveArgument(
    meta: ParamMetadata,
    metatype: unknown,
    ctx: { body: unknown; pathParams: Record<string, string>; query: URLSearchParams },
  ): Promise<unknown> {
    let value: unknown;
    switch (meta.type) {
      case 'param':
        value = meta.name ? ctx.pathParams[meta.name] : ctx.pathParams;
        break;
      case 'query':
        value = meta.name ? ctx.query.get(meta.name) ?? undefined : Object.fromEntries(ctx.query);
        break;
      case 'body':
        value = ctx.body;
        break;
    }

    // Pipe трансформує/валідує значення безпосередньо перед передачею в обробник.
    if (meta.pipe) {
      return meta.pipe.transform(value, { type: meta.type, name: meta.name, metatype });
    }
    return value;
  }

  /** Збирає незмінний `ExecutionContext` для поточного запиту. */
  private makeContext(
    req: http.IncomingMessage,
    method: string,
    url: URL,
    params: Record<string, string>,
    controller?: Constructor,
    handlerName?: string | symbol,
  ): ExecutionContext {
    const headers = req.headers;
    return {
      method,
      path: url.pathname,
      url: req.url ?? '/',
      headers,
      params,
      query: url.searchParams,
      controller,
      handlerName,
      getHeader(name: string): string | undefined {
        const value = headers[name.toLowerCase()];
        return Array.isArray(value) ? value[0] : value;
      },
    };
  }

  /**
   * Пише JSON-відповідь. Заголовок `X-Request-Id` ставимо ЗАВЖДИ, і беремо його
   * зі сховища (а не з параметра) — ще одна демонстрація ALS: навіть на етапі
   * відправлення id дістається з контексту запиту.
   */
  private send(res: http.ServerResponse, status: number, payload: unknown): void {
    if (res.headersSent) {
      res.end();
      return;
    }
    const body = payload === undefined ? '' : JSON.stringify(payload);
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      [REQUEST_ID_HEADER]: RequestContext.get()?.requestId ?? '',
    });
    res.end(body);
  }

  /** Аварійний вихід, якщо помилка сталася поза межами циклу (до RequestContext.run). */
  private lastResort(res: http.ServerResponse, err: unknown): void {
    if (res.headersSent) {
      res.end();
      return;
    }
    console.error('[fatal] помилка поза життєвим циклом', err);
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ statusCode: 500, message: 'Внутрішня помилка сервера' }));
  }
}

/** true, якщо серед параметрів методу є @Body(). */
function hasBodyParam(params: Map<number, ParamMetadata>): boolean {
  for (const meta of params.values()) {
    if (meta.type === 'body') return true;
  }
  return false;
}

/**
 * Тіло POST у `node:http` не парситься саме: збираємо чанки, на `end` робимо
 * `JSON.parse`. Порожнє тіло -> `undefined`. Зіпсований JSON -> `ValidationError`
 * (400 зі списком полів через фільтр), а не падіння процесу.
 */
function readJsonBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(chunk as Buffer));
    req.on('error', reject);
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve(undefined);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(
          new ValidationError([{ field: '(body)', message: 'Тіло запиту не є коректним JSON' }]),
        );
      }
    });
  });
}
