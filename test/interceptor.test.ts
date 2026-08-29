import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Get } from '../src/decorators/methods';
import { LoggingInterceptor } from '../src/interceptors/logging.interceptor';
import { withServer } from './helpers';

/**
 * LoggingInterceptor обгортає виклик і міряє тривалість. Підміняємо sink логу
 * на масив, щоб перевірити захоплений рядок замість реального stdout.
 */
test('LoggingInterceptor логує маршрут і тривалість у мілісекундах', async () => {
  const logs: string[] = [];
  const interceptor = new LoggingInterceptor((line) => logs.push(line));

  @Controller('ping')
  @Injectable()
  class PingController {
    @Get()
    ping() {
      return { pong: true };
    }
  }

  await withServer([PingController], { interceptors: [interceptor] }, async (base) => {
    const res = await fetch(`${base}/ping`);
    assert.equal(res.status, 200);
  });

  assert.equal(logs.length, 1, 'має бути рівно один рядок логу');
  const line = logs[0];
  assert.match(line, /GET \/ping/, 'рядок містить метод і шлях');
  // Той самий регекс, що в acceptance criteria: число + ms.
  assert.match(line, /[0-9]+(\.[0-9]+)? ?ms/, 'рядок містить тривалість у ms');
  // Друкуємо захоплений рядок у stdout, щоб grep по виводу `npm test` теж його бачив.
  console.log(line);
});
