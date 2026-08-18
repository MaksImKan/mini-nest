import 'reflect-metadata';

/**
 * Токен провайдера. Клас годиться як токен «сам по собі»
 * (резолв за типом), а `symbol`/`string` — для випадків, коли типу
 * недостатньо: інтерфейси в рантаймі не існують.
 */
export type Token = string | symbol | Function;

/** Ключ метаданих: мапа `індекс параметра -> токен`. */
export const INJECT_METADATA = Symbol('mini-nest:inject');

/**
 * Параметр-декоратор: явно вказує токен для параметра конструктора.
 *
 * Потрібен там, де `design:paramtypes` марний: інтерфейс стирається до
 * `Object`, примітиви неоднозначні. `@Inject(token)` перекриває тип і
 * каже контейнеру резолвити залежність саме за токеном.
 */
export function Inject(token: Token): ParameterDecorator {
  return (target, _propertyKey, parameterIndex) => {
    // target тут — конструктор класу (для параметрів конструктора).
    const existing: Map<number, Token> =
      Reflect.getMetadata(INJECT_METADATA, target) ?? new Map<number, Token>();
    existing.set(parameterIndex, token);
    Reflect.defineMetadata(INJECT_METADATA, existing, target);
  };
}

/** Повертає мапу `індекс -> токен` для конструктора (порожню, якщо @Inject не було). */
export function getInjectTokens(target: object): Map<number, Token> {
  return Reflect.getMetadata(INJECT_METADATA, target) ?? new Map<number, Token>();
}
