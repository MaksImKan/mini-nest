import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Get } from '../src/decorators/methods';
import { ExceptionFilter } from '../src/filters/exception.filter';
import { NotFoundError } from '../src/errors';
import { withServer } from './helpers';

/** Тихий sink помилок, щоб не засмічувати вивід тесту стеком навмисної помилки. */
const quietFilter = new ExceptionFilter(() => {});

@Controller('boomy')
@Injectable()
class BoomyController {
  @Get('unexpected')
  unexpected() {
    throw new Error('boom'); // неочікувана помилка
  }

  @Get('missing')
  missing() {
    throw new NotFoundError('Такого користувача немає');
  }
}

test('фільтр ловить неочікуване: Error(boom) -> 500 без boom і без стек-трейсу', async () => {
  await withServer([BoomyController], { filter: quietFilter }, async (base) => {
    const res = await fetch(`${base}/boomy/unexpected`);
    assert.equal(res.status, 500);

    const text = await res.text();
    // Той самий негатив-регекс, що в acceptance criteria.
    assert.doesNotMatch(text, /boom|at .*\.ts:/, 'назовні не тече ні message, ні стек');

    const body = JSON.parse(text);
    assert.equal(body.statusCode, 500);
  });
});

test('доменна помилка мапиться: NotFoundError -> 404 з осмисленим повідомленням', async () => {
  await withServer([BoomyController], { filter: quietFilter }, async (base) => {
    const res = await fetch(`${base}/boomy/missing`);
    assert.equal(res.status, 404);

    const body: any = await res.json();
    assert.equal(body.statusCode, 404);
    assert.match(body.message, /користувач/i, 'повідомлення осмислене, а не порожнє');
  });
});

test('фільтр ловить навіть те, що кинув interceptor', async () => {
  const throwingInterceptor = {
    async intercept() {
      throw new Error('boom-from-interceptor');
    },
  };

  await withServer(
    [BoomyController],
    { filter: quietFilter, interceptors: [throwingInterceptor] },
    async (base) => {
      const res = await fetch(`${base}/boomy/missing`);
      assert.equal(res.status, 500);
      const text = await res.text();
      assert.doesNotMatch(text, /boom/, 'повідомлення interceptor-а не тече назовні');
    },
  );
});
