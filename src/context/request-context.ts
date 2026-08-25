import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/**
 * Те, що живе «в межах одного запиту». Поки що лише `requestId`, але сюди
 * природно лягає й користувач після guard, і будь-що ще, що потрібно
 * коду глибоко в стеку без передавання параметром.
 */
export interface RequestStore {
  /** Наскрізний ідентифікатор запиту. */
  readonly requestId: string;
}

/**
 * Одне сховище на процес. `AsyncLocalStorage` тримає **окремий** store для
 * кожного асинхронного «ланцюга» викликів: усе, що запущено всередині
 * `als.run(store, cb)`, — включно з тим, що виконується після `await`, — бачить
 * саме цей store, а не сусідній. Саме тому паралельні запити не змішуються.
 */
const als = new AsyncLocalStorage<RequestStore>();

/**
 * Обгортка над AsyncLocalStorage. Диспетчер викликає `run(...)` на самому вершку
 * обробки запиту, а будь-який код нижче (сервіс, репозиторій, логер) дістає id
 * через `get()` / `getRequestId()` — без жодного параметра в сигнатурі.
 */
export const RequestContext = {
  /**
   * Запускає `callback` у контексті `store`. Має обгортати **весь** обробник
   * запиту: усе, що станеться після `await` всередині, залишиться в цьому ж
   * store. Якщо обгорнути лише частину — глибокі виклики store не побачать.
   */
  run<T>(store: RequestStore, callback: () => T): T {
    return als.run(store, callback);
  },

  /** Поточний store або `undefined`, якщо ми поза межами запиту. */
  get(): RequestStore | undefined {
    return als.getStore();
  },

  /**
   * requestId поточного запиту. Кидає, якщо викликано поза `run(...)` — це
   * майже завжди означає баг (забули обгорнути обробник), і мовчазний
   * `undefined` лише сховав би його.
   */
  getRequestId(): string {
    const store = als.getStore();
    if (!store) {
      throw new Error(
        'RequestContext.getRequestId() викликано поза межами запиту. ' +
          'Переконайтеся, що обробник обгорнуто в RequestContext.run(...).',
      );
    }
    return store.requestId;
  },
};

/** Заголовок, у якому клієнт може передати власний id, і яким ми відповідаємо. */
export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Бере id із заголовка `X-Request-Id` (якщо клієнт надіслав валідний рядок),
 * інакше генерує новий UUID. Так один і той самий id проходить крізь кілька
 * сервісів у розподіленій системі.
 */
export function resolveRequestId(headerValue: string | string[] | undefined): string {
  const fromHeader = Array.isArray(headerValue) ? headerValue[0] : headerValue;
  const trimmed = fromHeader?.trim();
  return trimmed ? trimmed : randomUUID();
}
