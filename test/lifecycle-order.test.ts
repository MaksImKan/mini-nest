import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Post } from '../src/decorators/methods';
import { Body } from '../src/decorators/params';
import { CanActivate, Middleware, MiniInterceptor, PipeTransform } from '../src/interfaces';
import { withServer } from './helpers';

/**
 * Головний тест частини 3: фіксує РЕАЛЬНИЙ порядок етапів циклу. Кожен етап —
 * справжній компонент, що дописує свою мітку в спільний масив під час виконання.
 * Тож масив відображає не «щось викликалось», а точну послідовність, яку
 * нав'язує диспетчер.
 */
test('порядок циклу: middleware → guard → interceptor:before → pipe → handler → interceptor:after', async () => {
  const trace: string[] = [];

  const pipe: PipeTransform = {
    transform(value) {
      trace.push('pipe');
      return value;
    },
  };

  @Controller('order')
  @Injectable()
  class OrderController {
    @Post()
    create(@Body(pipe) _body: unknown) {
      trace.push('handler');
      return { ok: true };
    }
  }

  const middleware: Middleware = {
    use() {
      trace.push('middleware');
    },
  };

  const guard: CanActivate = {
    canActivate() {
      trace.push('guard');
      return true;
    },
  };

  const interceptor: MiniInterceptor = {
    async intercept(_ctx, next) {
      trace.push('interceptor:before');
      const result = await next();
      trace.push('interceptor:after');
      return result;
    },
  };

  await withServer(
    [OrderController],
    { middlewares: [middleware], guards: [guard], interceptors: [interceptor] },
    async (base) => {
      const res = await fetch(`${base}/order`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ any: 'thing' }),
      });
      assert.equal(res.status, 201);
    },
  );

  assert.deepEqual(trace, [
    'middleware',
    'guard',
    'interceptor:before',
    'pipe',
    'handler',
    'interceptor:after',
  ]);
});
