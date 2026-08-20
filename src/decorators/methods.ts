import 'reflect-metadata';

/** HTTP-методи, які підтримує наш мінімальний фреймворк. */
export type HttpMethod = 'GET' | 'POST';

/** Опис одного маршруту, зібраний із декоратора методу. */
export interface RouteDefinition {
  /** HTTP-метод (GET/POST). */
  method: HttpMethod;
  /** Шлях відносно контролера, напр. `/:id` або `''`. */
  path: string;
  /** Ім'я методу-обробника на прототипі контролера. */
  handlerName: string | symbol;
}

/** Ключ метаданих: масив маршрутів, накопичених на класі контролера. */
export const ROUTES_METADATA = Symbol('mini-nest:routes');

/**
 * Фабрика декораторів методів. `@Get`/`@Post` — це її часткові застосування.
 *
 * Декоратор методу отримує `(target, propertyKey, descriptor)`, де `target` —
 * **прототип** класу. Клас дістаємо через `target.constructor` і дописуємо
 * маршрут у масив у його **власних** метаданих (`getOwnMetadata`), щоб маршрути
 * батьківського класу не «протікали» в дочірній через ланцюг прототипів.
 */
function createMappingDecorator(method: HttpMethod) {
  return (path = ''): MethodDecorator => {
    return (target, propertyKey) => {
      const ctor = (target as { constructor: Function }).constructor;

      const routes: RouteDefinition[] =
        Reflect.getOwnMetadata(ROUTES_METADATA, ctor) ?? [];

      routes.push({ method, path: normalizePath(path), handlerName: propertyKey });

      Reflect.defineMetadata(ROUTES_METADATA, routes, ctor);
    };
  };
}

/** Реєструє маршрут `GET <prefix><path>` на методі контролера. */
export const Get = createMappingDecorator('GET');

/** Реєструє маршрут `POST <prefix><path>` на методі контролера. */
export const Post = createMappingDecorator('POST');

/** Повертає всі маршрути, оголошені на класі контролера. */
export function getRoutes(target: object): RouteDefinition[] {
  return Reflect.getOwnMetadata(ROUTES_METADATA, target) ?? [];
}

/** Зводить шлях методу до `''` або `/segment[/...]`. */
function normalizePath(path: string): string {
  const trimmed = path.trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}` : '';
}
