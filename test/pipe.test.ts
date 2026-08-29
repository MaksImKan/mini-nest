import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Post } from '../src/decorators/methods';
import { Body } from '../src/decorators/params';
import { ZodValidationPipe, z } from '../src/pipes/zod-validation.pipe';
import { CreateUserSchema } from '../src/dto/create-user.dto';
import { withServer } from './helpers';

@Controller('users')
@Injectable()
class UsersController {
  @Post()
  create(@Body(new ZodValidationPipe(CreateUserSchema)) dto: unknown) {
    return dto;
  }
}

test('Zod-pipe: валідне тіло проходить (POST -> 201, повертається розпарсений об\'єкт)', async () => {
  await withServer([UsersController], {}, async (base) => {
    const res = await fetch(`${base}/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', name: 'Ada', age: 30 }),
    });
    assert.equal(res.status, 201);
    const body: any = await res.json();
    assert.equal(body.email, 'ada@example.com');
    assert.equal(body.age, 30);
  });
});

test('Zod-pipe: невалідне тіло -> 400 зі списком полів', async () => {
  await withServer([UsersController], {}, async (base) => {
    const res = await fetch(`${base}/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', name: 'A' }),
    });
    assert.equal(res.status, 400);

    const text = await res.text();
    assert.match(text, /email/, 'тіло відповіді містить назву поля');

    const body = JSON.parse(text);
    assert.ok(Array.isArray(body.errors), 'errors має бути списком');
    const emailError = body.errors.find((e: any) => e.field === 'email');
    assert.ok(emailError, 'у списку є поле email');
    assert.ok(emailError.message, 'із повідомленням');
  });
});

test('Zod-pipe працює як самостійний PipeTransform (одиничний тест без HTTP)', () => {
  const pipe = new ZodValidationPipe(z.object({ n: z.int() }));
  assert.deepEqual(pipe.transform({ n: 5 }, { type: 'body' }), { n: 5 });
  assert.throws(() => pipe.transform({ n: 'x' }, { type: 'body' }));
});
