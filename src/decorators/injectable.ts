import 'reflect-metadata';

/**
 * Скоупи життєвого циклу.
 * - `singleton` — один екземпляр на контейнер (за замовчуванням).
 * - `transient` — новий екземпляр на кожен `resolve`.
 */
export type Scope = 'singleton' | 'transient';

export interface InjectableOptions {
  scope?: Scope;
}

/** Ключ метаданих: чи позначено клас як придатний до створення контейнером. */
export const INJECTABLE_METADATA = Symbol('mini-nest:injectable');

/** Ключ метаданих: скоуп класу. */
export const SCOPE_METADATA = Symbol('mini-nest:scope');

/**
 * Позначає клас як провайдер, придатний до збирання контейнером.
 *
 * Під капотом це рівно два виклики `Reflect.defineMetadata`. Другий бонус
 * важливіший за перший: **сам факт наявності декоратора на класі змушує
 * TypeScript (за `emitDecoratorMetadata`) записати `design:paramtypes`** —
 * типи параметрів конструктора, за якими контейнер потім збирає граф.
 */
export function Injectable(options: InjectableOptions = {}): ClassDecorator {
  return (target) => {
    Reflect.defineMetadata(INJECTABLE_METADATA, true, target);
    Reflect.defineMetadata(SCOPE_METADATA, options.scope ?? 'singleton', target);
  };
}

/** true, якщо клас позначено `@Injectable()`. */
export function isInjectable(target: unknown): boolean {
  return typeof target === 'function' &&
    Reflect.getMetadata(INJECTABLE_METADATA, target) === true;
}

/** Скоуп класу (`singleton`, якщо не задано). */
export function getScope(target: object): Scope {
  return (Reflect.getMetadata(SCOPE_METADATA, target) as Scope) ?? 'singleton';
}
