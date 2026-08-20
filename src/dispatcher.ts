import 'reflect-metadata';
import http from 'node:http';
import { AddressInfo } from 'node:net';
import { Container, Constructor } from './container';
import { CompiledRoute, buildRoutes, matchRoute } from './router';
import { ParamMetadata } from './decorators/params';
import { ValidationError, ValidationPipe } from './pipes/validation.pipe';

/** Помилка «не знайшов тіло/JSON зіпсовано» — віддається як 400. */
class BadRequestError extends Error {}

/**
 * HTTP-шар поверх `node:http`. Жодних сторонніх веб-фреймворків —
 * маршрутизація повністю наша.
 *
 * Життєвий цикл запиту:
 *   1. розібрати метод і шлях;
 *   2. знайти маршрут у таблиці, зібраній із метаданих декораторів;
 *   3. за мапою параметрів зібрати масив аргументів (body/param/query);
 *   4. зарезолвити контролер через контейнер із частини 1 і викликати метод;
 *   5. серіалізувати результат у JSON.
 */
export class Application {
  private readonly routes: CompiledRoute[];

  constructor(
    private readonly container: Container,
    controllers: Constructor[],
  ) {
    this.routes = buildRoutes(controllers);
  }

  /** Створює (але не запускає) `http.Server` з нашим обробником. */
  createServer(): http.Server {
    return http.createServer((req, res) => {
      this.handle(req, res).catch((err) => this.sendError(res, err));
    });
  }

  /** Піднімає сервер і повертає фактичний порт (зручно для тестів із портом 0). */
  async listen(port = 0): Promise<{ server: http.Server; port: number }> {
    const server = this.createServer();
    await new Promise<void>((resolve) => server.listen(port, resolve));
    const actualPort = (server.address() as AddressInfo).port;
    return { server, port: actualPort };
  }

  private async handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = req.method ?? 'GET';

    const match = matchRoute(this.routes, method, url.pathname);
    if (!match) {
      this.sendJson(res, 404, {
        statusCode: 404,
        message: `Маршрут ${method} ${url.pathname} не знайдено`,
      });
      return;
    }

    const { route, pathParams } = match;

    // Тіло читаємо лише коли воно взагалі очікується (є @Body або не-GET).
    const needsBody =
      method !== 'GET' && hasBodyParam(route.params);
    const body = needsBody ? await readJsonBody(req) : undefined;

    const args = await this.buildArguments(route, {
      body,
      pathParams,
      query: url.searchParams,
    });

    // Контролер створює саме контейнер із частини 1 — з тим самим синглтоном
    // сервісу, що й деінде в застосунку.
    const instance = this.container.resolve<Record<string | symbol, Function>>(
      route.controller,
    );
    const result = await instance[route.handlerName](...args);

    const status = method === 'POST' ? 201 : 200;
    this.sendJson(res, status, result);
  }

  /**
   * Будує масив аргументів методу за мапою `індекс -> джерело`. Для @Body
   * додатково прогонить значення через валідаційний pipe, використавши тип
   * параметра з `design:paramtypes` як цільовий DTO.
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
    switch (meta.type) {
      case 'param':
        return meta.name ? ctx.pathParams[meta.name] : ctx.pathParams;
      case 'query':
        return meta.name ? ctx.query.get(meta.name) ?? undefined : Object.fromEntries(ctx.query);
      case 'body':
        return ValidationPipe.transform(ctx.body, metatype);
    }
  }

  private sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
    const body = payload === undefined ? '' : JSON.stringify(payload);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(body);
  }

  private sendError(res: http.ServerResponse, err: unknown): void {
    if (res.headersSent) {
      res.end();
      return;
    }

    if (err instanceof ValidationError) {
      this.sendJson(res, 400, {
        statusCode: 400,
        message: 'Помилка валідації',
        errors: err.errors,
      });
      return;
    }

    if (err instanceof BadRequestError) {
      this.sendJson(res, 400, { statusCode: 400, message: err.message });
      return;
    }

    const message = err instanceof Error ? err.message : 'Внутрішня помилка';
    this.sendJson(res, 500, { statusCode: 500, message });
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
 * Тіло POST у `node:http` не парситься саме: збираємо чанки на `data`,
 * а на `end` робимо `JSON.parse`. Порожнє тіло -> `undefined`.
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
        reject(new BadRequestError('Тіло запиту не є коректним JSON'));
      }
    });
  });
}
