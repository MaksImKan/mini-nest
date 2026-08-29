import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UserController } from '../src/example/user.controller';
import { UsersService } from '../src/services/users.service';
import { withServer } from './helpers';

/**
 * HTTP-шар кінець-у-кінець на прикладі демо-контролера. Валідація тепер на Zod,
 * а сервіс дістає дані з репозиторія — але зовні поведінка та сама, що в ДЗ #7.
 *
 * UserController захищений `@UseGuards(new AuthGuard())`, тож усі запити тут
 * ідуть із заголовком Authorization (див. AUTH).
 */
const AUTH = { authorization: 'Bearer test' };

test('@Param: GET /users/42 повертає користувача з id 42', async () => {
  await withServer([UserController], {}, async (base) => {
    const res = await fetch(`${base}/users/42`, { headers: { ...AUTH } });
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.equal(body.id, 42);
  });
});

test('@Query: GET /users?limit=5 — 5 доходить до методу окремим аргументом', async () => {
  await withServer([UserController], {}, async (base) => {
    const res = await fetch(`${base}/users?limit=5`, { headers: { ...AUTH } });
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.equal(body.limit, 5);
    assert.ok(Array.isArray(body.items));
  });
});

test('@Body валідний: POST /users -> 201, розпарсений об\'єкт у методі', async () => {
  await withServer([UserController], {}, async (base) => {
    const res = await fetch(`${base}/users`, {
      method: 'POST',
      headers: { ...AUTH, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', name: 'Ada' }),
    });
    assert.equal(res.status, 201);
    const body: any = await res.json();
    assert.equal(body.email, 'ada@example.com');
    assert.equal(body.name, 'Ada');
    assert.ok(typeof body.id === 'number', 'створеному користувачу присвоєно id');
  });
});

test('валідація Zod відхиляє: POST з невалідним email -> 400 зі списком полів', async () => {
  await withServer([UserController], {}, async (base) => {
    const res = await fetch(`${base}/users`, {
      method: 'POST',
      headers: { ...AUTH, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', name: 'Ada' }),
    });
    assert.equal(res.status, 400);

    const text = await res.text();
    assert.match(text, /email/);

    const body = JSON.parse(text);
    assert.ok(Array.isArray(body.errors), 'errors має бути списком');
    const emailError = body.errors.find((e: any) => e.field === 'email');
    assert.ok(emailError, 'у списку є поле email');
  });
});

test('доменна помилка: GET /users/999 -> 404 (репозиторій не знайшов)', async () => {
  await withServer([UserController], {}, async (base) => {
    const res = await fetch(`${base}/users/999`, { headers: { ...AUTH } });
    assert.equal(res.status, 404);
    const body: any = await res.json();
    assert.match(body.message, /999/);
  });
});

test('контейнер із частини 1 задіяно: контролер і граф ділять один синглтон', async () => {
  await withServer([UserController], {}, async (_base, container) => {
    const controller = container.resolve<UserController>(UserController);
    const service = container.resolve<UsersService>(UsersService);
    assert.equal((controller as any).users, service);
  });
});
