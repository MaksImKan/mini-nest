import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Get } from '../src/decorators/methods';
import { AuthGuard } from '../src/guards/auth.guard';
import { withServer } from './helpers';

/**
 * Guard спрацьовує ДО обробника. Щоб довести, що обробник не викликається,
 * рахуємо його виклики лічильником.
 */
test('AuthGuard блокує запит без Authorization: 403 і обробник НЕ викликається', async () => {
  let handlerCalls = 0;

  @Controller('secret')
  @Injectable()
  class SecretController {
    @Get()
    read() {
      handlerCalls += 1;
      return { secret: 42 };
    }
  }

  await withServer([SecretController], { guards: [new AuthGuard()] }, async (base) => {
    const res = await fetch(`${base}/secret`); // без заголовка Authorization
    assert.equal(res.status, 403);
    assert.equal(handlerCalls, 0, 'обробник не мав викликатися при відмові guard');
  });
});

test('AuthGuard пропускає запит із Authorization: 200 і обробник викликано', async () => {
  let handlerCalls = 0;

  @Controller('secret2')
  @Injectable()
  class Secret2Controller {
    @Get()
    read() {
      handlerCalls += 1;
      return { secret: 42 };
    }
  }

  await withServer([Secret2Controller], { guards: [new AuthGuard()] }, async (base) => {
    const res = await fetch(`${base}/secret2`, {
      headers: { authorization: 'Bearer token' },
    });
    assert.equal(res.status, 200);
    assert.equal(handlerCalls, 1);
    const body: any = await res.json();
    assert.equal(body.secret, 42);
  });
});
