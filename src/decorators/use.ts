import 'reflect-metadata';
import { Constructor } from '../container';
import { CanActivate, MiniInterceptor } from '../interfaces';

/**
 * Декоратори прив'язки guard'ів та interceptor'ів до конкретного маршруту (або
 * до всього контролера) — замість глобального списку «на всі маршрути».
 *
 * Обидва декоратори працюють і на класі, і на методі: якщо `propertyKey` заданий
 * — записуємо метадані на пару (прототип, метод); якщо ні — на клас. Диспетчер
 * під час запиту склеює рівні: спершу guard'и контролера, потім — методу.
 */

export const USE_GUARDS_METADATA = Symbol('mini-nest:use-guards');
export const USE_INTERCEPTORS_METADATA = Symbol('mini-nest:use-interceptors');

/** Прив'язує guard'и до контролера (`@UseGuards(...)` над класом) або методу. */
export function UseGuards(...guards: CanActivate[]) {
  return (target: object, propertyKey?: string | symbol): void => {
    if (propertyKey !== undefined) {
      Reflect.defineMetadata(USE_GUARDS_METADATA, guards, target, propertyKey);
    } else {
      Reflect.defineMetadata(USE_GUARDS_METADATA, guards, target);
    }
  };
}

/** Прив'язує interceptor'и до контролера або методу. */
export function UseInterceptors(...interceptors: MiniInterceptor[]) {
  return (target: object, propertyKey?: string | symbol): void => {
    if (propertyKey !== undefined) {
      Reflect.defineMetadata(USE_INTERCEPTORS_METADATA, interceptors, target, propertyKey);
    } else {
      Reflect.defineMetadata(USE_INTERCEPTORS_METADATA, interceptors, target);
    }
  };
}

/** Guard'и для маршруту: рівень контролера + рівень методу (у цьому порядку). */
export function getRouteGuards(
  controller: Constructor,
  handlerName: string | symbol,
): CanActivate[] {
  const onClass: CanActivate[] = Reflect.getMetadata(USE_GUARDS_METADATA, controller) ?? [];
  const onMethod: CanActivate[] =
    Reflect.getMetadata(USE_GUARDS_METADATA, controller.prototype, handlerName) ?? [];
  return [...onClass, ...onMethod];
}

/** Interceptor'и для маршруту: рівень контролера + рівень методу (у цьому порядку). */
export function getRouteInterceptors(
  controller: Constructor,
  handlerName: string | symbol,
): MiniInterceptor[] {
  const onClass: MiniInterceptor[] =
    Reflect.getMetadata(USE_INTERCEPTORS_METADATA, controller) ?? [];
  const onMethod: MiniInterceptor[] =
    Reflect.getMetadata(USE_INTERCEPTORS_METADATA, controller.prototype, handlerName) ?? [];
  return [...onClass, ...onMethod];
}
