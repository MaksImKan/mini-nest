import 'reflect-metadata';
import { PipeTransform } from '../interfaces';

/** Джерело, звідки диспетчер має взяти значення аргументу. */
export type ParamType = 'body' | 'param' | 'query';

/** Опис одного параметра методу: звідки брати і (для param/query) під яким іменем. */
export interface ParamMetadata {
  type: ParamType;
  /** Ім'я path-параметра чи query-ключа. Для `@Body()` не використовується. */
  name?: string;
  /** Необов'язковий pipe, який трансформує/валідує значення перед передачею в метод. */
  pipe?: PipeTransform;
}

/**
 * Ключ метаданих: мапа `індекс аргументу -> звідки його брати`.
 * Зберігається на парі (прототип, ім'я методу) — так само, як TypeScript
 * зберігає `design:paramtypes`.
 */
export const PARAMS_METADATA = Symbol('mini-nest:params');

/** Записує в метадані методу, що аргумент №`index` треба взяти за описом `meta`. */
function defineParam(
  target: object,
  propertyKey: string | symbol,
  parameterIndex: number,
  meta: ParamMetadata,
): void {
  const map: Map<number, ParamMetadata> =
    Reflect.getOwnMetadata(PARAMS_METADATA, target, propertyKey) ??
    new Map<number, ParamMetadata>();

  map.set(parameterIndex, meta);

  Reflect.defineMetadata(PARAMS_METADATA, map, target, propertyKey);
}

/**
 * Спільна фабрика для `@Param`/`@Query`. Параметр-декоратор нічого не витягує
 * сам — лише записує в метадані, що аргумент №`index` треба взяти з `type` під
 * іменем `name`. Реальне діставання робить диспетчер під час виклику.
 */
function createNamedParamDecorator(type: ParamType) {
  return (name?: string): ParameterDecorator => {
    return (target, propertyKey, parameterIndex) => {
      if (propertyKey === undefined) return; // параметри конструктора нас не цікавлять
      defineParam(target, propertyKey, parameterIndex, { type, name });
    };
  };
}

/**
 * Аргумент береться з (розпарсеного та, за наявності pipe, провалідованого) тіла.
 * На відміну від `@Param`/`@Query`, `@Body` приймає **необов'язковий pipe** —
 * саме тут вмикається валідація на Zod: `@Body(new ZodValidationPipe(schema))`.
 */
export function Body(pipe?: PipeTransform): ParameterDecorator {
  return (target, propertyKey, parameterIndex) => {
    if (propertyKey === undefined) return;
    defineParam(target, propertyKey, parameterIndex, { type: 'body', pipe });
  };
}

/** Аргумент береться з path-параметра, напр. `@Param('id')` для `/users/:id`. */
export const Param = createNamedParamDecorator('param');

/** Аргумент береться з query-рядка, напр. `@Query('limit')` для `?limit=5`. */
export const Query = createNamedParamDecorator('query');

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
