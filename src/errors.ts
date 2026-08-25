/**
 * Доменні помилки, які кидає бізнес-логіка (сервіси/репозиторії) або guard.
 * Вони нічого не знають про HTTP — це робота exception-фільтра: саме він
 * перетворює тип помилки на конкретний статус-код. Так сервіс лишається чистим:
 * він кидає «не знайшов», а не «віддай 404».
 */

/** «Ресурсу не існує». Фільтр мапить у 404. */
export class NotFoundError extends Error {
  constructor(message = 'Ресурс не знайдено') {
    super(message);
    this.name = 'NotFoundError';
  }
}

/** «Доступ заборонено». Кидається, коли guard повернув false. Фільтр мапить у 403. */
export class ForbiddenError extends Error {
  constructor(message = 'Доступ заборонено') {
    super(message);
    this.name = 'ForbiddenError';
  }
}
