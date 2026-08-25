import 'reflect-metadata';

/**
 * Ключ метаданих: базовий шлях (префікс) контролера.
 *
 * `@Controller('users')` не робить нічого «магічного» — він лише кладе
 * рядок префікса в метадані класу. Маршрутизатор (`router.ts`) прочитає
 * його пізніше й склеїть із шляхами методів. Саме тому список маршрутів
 * ніде не хардкодиться: він повністю виводиться з метаданих.
 */
export const CONTROLLER_METADATA = Symbol('mini-nest:controller');

/**
 * Декоратор класу-контролера. Записує базовий шлях у метадані.
 *
 * @param prefix базовий шлях, напр. `'users'` або `'/users'`. Порожній
 *   рядок означає монтування в корінь.
 */
export function Controller(prefix = ''): ClassDecorator {
  return (target) => {
    Reflect.defineMetadata(CONTROLLER_METADATA, normalizePrefix(prefix), target);
  };
}

/** true, якщо клас позначено `@Controller(...)`. */
export function isController(target: unknown): boolean {
  return (
    typeof target === 'function' &&
    Reflect.hasMetadata(CONTROLLER_METADATA, target)
  );
}

/** Префікс контролера (`''`, якщо декоратора немає). */
export function getControllerPrefix(target: object): string {
  return Reflect.getMetadata(CONTROLLER_METADATA, target) ?? '';
}

/**
 * Зводить префікс до вигляду `''` або `/segment[/segment...]`:
 * прибирає зайві слеші по краях, щоб склейка з шляхом методу була
 * передбачуваною.
 */
function normalizePrefix(prefix: string): string {
  const trimmed = prefix.trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}` : '';
}
