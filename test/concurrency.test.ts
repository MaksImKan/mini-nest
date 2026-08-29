import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Get } from '../src/decorators/methods';
import { UsersService } from '../src/services/users.service';
import { REQUEST_ID_HEADER } from '../src/context/request-context';
import { withServer } from './helpers';

/**
 * Контролер, що навмисно «чекає» перед тим, як спитати глибину про requestId.
 * Пауза на await — саме той момент, коли глобальна змінна протекла б: event loop
 * встиг би обробити інші запити й перезаписати спільний стан. AsyncLocalStorage
 * такого не допускає — кожен ланцюг тримає свій store.
 */
@Controller('slow')
@Injectable()
class SlowController {
  constructor(private readonly users: UsersService) {}

  @Get()
  async whoami() {
    // Випадкова пауза, щоб гарантовано перемішати обробку паралельних запитів.
    await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 25)));
    return { requestId: this.users.whoami() };
  }
}

test('паралельні запити не змішують контексти: 10 одночасних, жоден id не протік', async () => {
  await withServer([SlowController], {}, async (base) => {
    const ids = Array.from({ length: 10 }, (_, i) => `req-${i}`);

    const results = await Promise.all(
      ids.map(async (id) => {
        const res = await fetch(`${base}/slow`, {
          headers: { [REQUEST_ID_HEADER]: id },
        });
        const body: any = await res.json();
        return { sent: id, header: res.headers.get(REQUEST_ID_HEADER), seen: body.requestId };
      }),
    );

    for (const r of results) {
      // Кожна відповідь несе рівно свій id — і в заголовку, і на глибині сервісу.
      assert.equal(r.header, r.sent, `заголовок відповіді для ${r.sent} має збігатися`);
      assert.equal(r.seen, r.sent, `глибокий виклик для ${r.sent} побачив саме свій id`);
    }

    // І для повноти: усі побачені id — різні (жодного дубля/протікання).
    const seen = new Set(results.map((r) => r.seen));
    assert.equal(seen.size, ids.length, 'усі 10 requestId унікальні');
  });
});
