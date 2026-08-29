import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Get } from '../src/decorators/methods';
import { UseGuards, UseInterceptors } from '../src/decorators/use';
import { AuthGuard } from '../src/guards/auth.guard';
import { LoggingInterceptor } from '../src/interceptors/logging.interceptor';
import { withServer } from './helpers';

/**
 * Guard та interceptor прив'язуються ДО МАРШРУТУ через @UseGuards/@UseInterceptors,
 * а не глобально. Доводимо, що захищений контролер вимагає Authorization, а
 * сусідній — без декоратора — лишається відкритим у тому самому застосунку.
 */

@UseInterceptors(new LoggingInterceptor(() => {}))
@UseGuards(new AuthGuard())
@Controller('guarded')
@Injectable()
class GuardedController {
  @Get()
  read() {
    return { ok: true };
  }
}

@Controller('open')
@Injectable()
class OpenController {
  @Get()
  read() {
    return { ok: true };
  }
}

test('@UseGuards захищає лише свій контролер: /guarded без Authorization -> 403', async () => {
  await withServer([GuardedController, OpenController], {}, async (base) => {
    const res = await fetch(`${base}/guarded`);
    assert.equal(res.status, 403);
  });
});

test('@UseGuards пропускає свій контролер із Authorization -> 200', async () => {
  await withServer([GuardedController, OpenController], {}, async (base) => {
    const res = await fetch(`${base}/guarded`, { headers: { authorization: 'Bearer t' } });
    assert.equal(res.status, 200);
  });
});

test('сусідній контролер без @UseGuards лишається відкритим (глобального guard немає)', async () => {
  await withServer([GuardedController, OpenController], {}, async (base) => {
    const res = await fetch(`${base}/open`); // без Authorization
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.equal(body.ok, true);
  });
});
