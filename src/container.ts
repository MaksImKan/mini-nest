import 'reflect-metadata';
import { getScope, isInjectable, Scope } from './decorators/injectable';
import { getInjectTokens, Token } from './decorators/inject';

export type Constructor<T = unknown> = new (...args: any[]) => T;

/** Опис того, що ховається за токеном у реєстрі контейнера. */
type Provider =
  | { kind: 'class'; useClass: Constructor }
  | { kind: 'value'; useValue: unknown };

/**
 * Помилка циклічної залежності. Головна відмінність від
 * `RangeError: Maximum call stack size exceeded` — вона називає весь ланцюг.
 */
export class CircularDependencyError extends Error {
  constructor(public readonly chain: string) {
    super(`Циклічна залежність: ${chain}`);
    this.name = 'CircularDependencyError';
  }
}

/** Помилка, коли контейнер не знає, як створити залежність. */
export class ResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ResolutionError';
  }
}

function tokenName(token: Token): string {
  if (typeof token === 'function') return token.name;
  if (typeof token === 'symbol') return token.description ?? token.toString();
  return String(token);
}

/**
 * IoC-контейнер: читає метадані конструктора й сам збирає граф залежностей.
 */
export class Container {
  /** Явні реєстрації за токеном (для @Inject та підміни інтерфейсів). */
  private readonly providers = new Map<Token, Provider>();
  /** Кеш синглтонів. Ключ — конструктор, тож дедуплікація по класу. */
  private readonly singletons = new Map<Constructor, unknown>();

  /** Зареєструвати клас під токеном (напр. реалізацію інтерфейсу). */
  register(token: Token, useClass: Constructor): this {
    this.providers.set(token, { kind: 'class', useClass });
    return this;
  }

  /** Зареєструвати готове значення під токеном (конфіг, константа, мок). */
  registerValue(token: Token, useValue: unknown): this {
    this.providers.set(token, { kind: 'value', useValue });
    return this;
  }

  /**
   * Створити (або дістати з кешу) екземпляр за токеном.
   * `path` — шлях резолву; передається рекурсивно для детекції циклу.
   */
  resolve<T>(token: Token, path: Constructor[] = []): T {
    // 1. Значення повертаємо як є — воно не має залежностей.
    const provider = this.providers.get(token);
    if (provider?.kind === 'value') {
      return provider.useValue as T;
    }

    // 2. Знаходимо конкретний клас: із реєстру за токеном або сам токен-клас.
    const ctor = this.resolveConstructor(token, provider);

    // 3. Детекція циклу ДО входу в клас: якщо він уже у шляху — кидаємо
    //    зрозумілу помилку з усім ланцюгом (A -> B -> A).
    if (path.includes(ctor)) {
      const chain = [...path, ctor].map((c) => c.name).join(' -> ');
      throw new CircularDependencyError(chain);
    }

    const scope: Scope = getScope(ctor);

    // 4. Синглтон? Повертаємо кешований екземпляр, якщо є.
    if (scope === 'singleton' && this.singletons.has(ctor)) {
      return this.singletons.get(ctor) as T;
    }

    // 5. Клас має бути позначений @Injectable — інакше немає й метаданих.
    if (!isInjectable(ctor)) {
      throw new ResolutionError(
        `Клас ${ctor.name} не позначено @Injectable(). ` +
          `Метаданих для нього немає, зібрати неможливо.`,
      );
    }

    // 6. Рекурсивно збираємо аргументи конструктора.
    const paramTypes: unknown[] =
      Reflect.getMetadata('design:paramtypes', ctor) ?? [];
    const injectTokens = getInjectTokens(ctor);
    const nextPath = [...path, ctor];

    const args = paramTypes.map((paramType, index) => {
      // Явний @Inject завжди перекриває виведений тип.
      const explicit = injectTokens.get(index);
      const depToken = (explicit ?? paramType) as Token | undefined;

      // Інтерфейс стерся до Object, або тип невідомий — потрібен @Inject.
      if (depToken === undefined || depToken === Object) {
        throw new ResolutionError(
          `Не можу зарезолвити параметр #${index} класу ${ctor.name}. ` +
            `Схоже, це інтерфейс/примітив (стерто до Object). ` +
            `Додайте @Inject(token) і зареєструйте провайдера.`,
        );
      }

      return this.resolve(depToken, nextPath);
    });

    const instance = new ctor(...args) as T;

    // 7. Кешуємо лише синглтони; transient щоразу новий.
    if (scope === 'singleton') {
      this.singletons.set(ctor, instance);
    }
    return instance;
  }

  private resolveConstructor(token: Token, provider?: Provider): Constructor {
    if (provider?.kind === 'class') return provider.useClass;
    if (typeof token === 'function') return token as Constructor;
    throw new ResolutionError(
      `Немає провайдера для токена "${tokenName(token)}". ` +
        `Зареєструйте його: container.register(token, SomeClass).`,
    );
  }
}
