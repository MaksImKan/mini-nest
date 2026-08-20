import 'reflect-metadata';
import { Constructor } from './container';
import { getControllerPrefix, isController } from './decorators/controller';
import {
  HttpMethod,
  RouteDefinition,
  getRoutes,
} from './decorators/methods';
import { ParamMetadata, getParamsMetadata } from './decorators/params';

/**
 * Зібраний маршрут: усе, що потрібно диспетчеру, щоб обробити запит, —
 * без єдиного захардкодженого шляху. Все прочитано з метаданих декораторів.
 */
export interface CompiledRoute {
  method: HttpMethod;
  /** Повний шлях: префікс контролера + шлях методу, напр. `/users/:id`. */
  fullPath: string;
  /** Клас контролера — його диспетчер зарезолвить через контейнер. */
  controller: Constructor;
  /** Ім'я методу-обробника. */
  handlerName: string | symbol;
  /** Мапа `індекс аргументу -> джерело` (з @Body/@Param/@Query). */
  params: Map<number, ParamMetadata>;
  /** Регулярка для матчингу шляху запиту. */
  matcher: RegExp;
  /** Імена path-параметрів у порядку появи в шляху. */
  paramNames: string[];
}

/** Результат матчингу: сам маршрут і витягнуті path-параметри. */
export interface RouteMatch {
  route: CompiledRoute;
  pathParams: Record<string, string>;
}

/**
 * Будує таблицю маршрутів зі списку класів-контролерів.
 *
 * Ключова ідея завдання: жодного масиву шляхів руками. Для кожного
 * контролера читаємо префікс (`Reflect.getMetadata` під капотом
 * `getControllerPrefix`) та його маршрути (`getRoutes`), склеюємо шляхи й
 * компілюємо матчер.
 */
export function buildRoutes(controllers: Constructor[]): CompiledRoute[] {
  const compiled: CompiledRoute[] = [];

  for (const controller of controllers) {
    if (!isController(controller)) {
      throw new Error(
        `Клас ${controller.name} не позначено @Controller(). ` +
          `Маршрути збираються лише з контролерів.`,
      );
    }

    const prefix = getControllerPrefix(controller);
    const routes: RouteDefinition[] = getRoutes(controller);

    for (const route of routes) {
      const fullPath = joinPath(prefix, route.path);
      const { matcher, paramNames } = compilePath(fullPath);

      compiled.push({
        method: route.method,
        fullPath,
        controller,
        handlerName: route.handlerName,
        params: getParamsMetadata(controller.prototype, route.handlerName),
        matcher,
        paramNames,
      });
    }
  }

  return compiled;
}

/**
 * Знаходить маршрут за методом і шляхом. Повертає збіг разом із розпарсеними
 * path-параметрами або `null`, якщо нічого не підійшло.
 */
export function matchRoute(
  routes: CompiledRoute[],
  method: string,
  pathname: string,
): RouteMatch | null {
  const normalizedPath = stripTrailingSlash(pathname);

  for (const route of routes) {
    if (route.method !== method) continue;

    const m = route.matcher.exec(normalizedPath);
    if (!m) continue;

    const pathParams: Record<string, string> = {};
    route.paramNames.forEach((name, i) => {
      pathParams[name] = decodeURIComponent(m[i + 1]);
    });

    return { route, pathParams };
  }

  return null;
}

/** Склеює префікс контролера й шлях методу в один нормалізований шлях. */
function joinPath(prefix: string, path: string): string {
  const full = `${prefix}${path}`;
  return full === '' ? '/' : full;
}

/**
 * Компілює шлях-шаблон у регулярку. Сегменти на кшталт `:id` стають
 * групами захоплення, а їхні імена запам'ятовуються по порядку.
 */
function compilePath(path: string): { matcher: RegExp; paramNames: string[] } {
  const paramNames: string[] = [];

  const pattern = path
    .split('/')
    .map((segment) => {
      if (segment.startsWith(':')) {
        paramNames.push(segment.slice(1));
        return '([^/]+)';
      }
      return escapeRegExp(segment);
    })
    .join('/');

  return { matcher: new RegExp(`^${pattern}$`), paramNames };
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Прибирає завершальний слеш (окрім кореня), щоб `/users/` == `/users`. */
function stripTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}
