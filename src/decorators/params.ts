import 'reflect-metadata';

/** Джерело, звідки диспетчер має взяти значення аргументу. */
export type ParamType = 'body' | 'param' | 'query';

/** Опис одного параметра методу: звідки брати і (для param/query) під яким іменем. */
export interface ParamMetadata {
  type: ParamType;
  /** Ім'я path-параметра чи query-ключа. Для `@Body()` не використовується. */
  name?: string;
}

/**
 * Ключ метаданих: мапа `індекс аргументу -> звідки його брати`.
 * Зберігається на парі (прототип, ім'я методу) — так само, як TypeScript
 * зберігає `design:paramtypes`.
 */
export const PARAMS_METADATA = Symbol('mini-nest:params');

/**
 * Спільна фабрика параметр-декораторів.
 *
 * Параметр-декоратор отримує `(target, propertyKey, parameterIndex)`. Він
 * **нічого не витягує сам** — лише записує в метадані, що аргумент №`index`
 * треба взяти з `type` (і, за потреби, під іменем `name`). Реальне діставання
 * значення робить диспетчер під час виклику, будуючи масив аргументів за цією
 * мапою. Індекс параметра і є ключем мапи.
 */
function createParamDecorator(type: ParamType) {
  return (name?: string): ParameterDecorator => {
    return (target, propertyKey, parameterIndex) => {
      if (propertyKey === undefined) return; // параметри конструктора нас не цікавлять

      const map: Map<number, ParamMetadata> =
        Reflect.getOwnMetadata(PARAMS_METADATA, target, propertyKey) ??
        new Map<number, ParamMetadata>();

      map.set(parameterIndex, { type, name });

      Reflect.defineMetadata(PARAMS_METADATA, map, target, propertyKey);
    };
  };
}

/** Аргумент береться з (розпарсеного та, за наявності DTO, валідованого) тіла запиту. */
export const Body = createParamDecorator('body');

/** Аргумент береться з path-параметра, напр. `@Param('id')` для `/users/:id`. */
export const Param = createParamDecorator('param');

/** Аргумент береться з query-рядка, напр. `@Query('limit')` для `?limit=5`. */
export const Query = createParamDecorator('query');

/** Повертає мапу `індекс -> джерело` для конкретного методу контролера. */
export function getParamsMetadata(
  target: object,
  propertyKey: string | symbol,
): Map<number, ParamMetadata> {
  return (
    Reflect.getOwnMetadata(PARAMS_METADATA, target, propertyKey) ??
    new Map<number, ParamMetadata>()
  );
}
