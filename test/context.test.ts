import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WhoamiController } from '../src/example/user.controller';
import { REQUEST_ID_HEADER } from '../src/context/request-context';
import { withServer } from './helpers';

/**
 * AsyncLocalStorage наскрізь. `GET /whoami` доходить до сервісу, той — до
 * репозиторія (на два рівні глибше обробника), і найглибший рівень повертає
 * requestId, ПРОЧИТАНИЙ ЗІ СХОВИЩА (у сигнатурах — жодного id-параметра).
 */
test('ALS: сервіс на два рівні глибше бачить той самий requestId, що й у заголовку', async () => {
  await withServer([WhoamiController], {}, async (base) => {
    const res = await fetch(`${base}/whoami`, { headers: { authorization: 'Bearer t' } });
    assert.equal(res.status, 200);

    const headerId = res.headers.get(REQUEST_ID_HEADER);
    assert.ok(headerId, 'відповідь має заголовок X-Request-Id');

    const body: any = await res.json();
    // Той id, що його побачив найглибший виклик, дорівнює заголовку відповіді.
    assert.equal(body.requestId, headerId);
  });
});

test('X-Request-Id: якщо клієнт надіслав свій — повертається саме він (і його бачить глибина)', async () => {
  await withServer([WhoamiController], {}, async (base) => {
    const clientId = 'client-supplied-42';
    const res = await fetch(`${base}/whoami`, {
      headers: { authorization: 'Bearer t', [REQUEST_ID_HEADER]: clientId },
    });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get(REQUEST_ID_HEADER), clientId);

    const body: any = await res.json();
    assert.equal(body.requestId, clientId);
  });
});

test('X-Request-Id присутній навіть на відповіді без маршруту (404)', async () => {
  await withServer([WhoamiController], {}, async (base) => {
    const res = await fetch(`${base}/no-such-route`);
    assert.equal(res.status, 404);
    assert.ok(res.headers.get(REQUEST_ID_HEADER), 'заголовок є і на помилковій відповіді');
  });
});
