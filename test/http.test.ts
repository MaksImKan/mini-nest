import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { Container } from '../src/container';
import { Application } from '../src/dispatcher';
import { Injectable } from '../src/decorators/injectable';
import { Controller } from '../src/decorators/controller';
import { Get, Post } from '../src/decorators/methods';
import { Body, Param, Query } from '../src/decorators/params';
import { CreateUserDto } from '../src/dto/create-user.dto';
import { UserController } from '../src/example/user.controller';
import { UsersService } from '../src/example/users.service';

/** Піднімає застосунок на випадковому порту й гарантовано гасить сервер. */
async function withServer(
  controllers: any[],
  fn: (base: string, container: Container) => Promise<void>,
): Promise<void> {
  const container = new Container();
  const app = new Application(container, controllers);
  const { server, port } = await app.listen(0);
  try {
    await fn(`http://localhost:${port}`, container);
  } finally {
    await new Promise<void>((resolve) => (server as Server).close(() => resolve()));
  }
}

test('@Param: GET /users/42 повертає тіло з 42', async () => {
  await withServer([UserController], async (base) => {
    const res = await fetch(`${base}/users/42`);
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.equal(body.id, 42);
  });
});

test('@Query: GET /users?limit=5 — 5 доходить до методу окремим аргументом', async () => {
  await withServer([UserController], async (base) => {
    const res = await fetch(`${base}/users?limit=5`);
    assert.equal(res.status, 200);
    const body: any = await res.json();
    assert.equal(body.limit, 5);
  });
});

test('@Body валідний: POST /users -> 201, розпарсений об\'єкт у методі', async () => {
  await withServer([UserController], async (base) => {
    const res = await fetch(`${base}/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ada@example.com', name: 'Ada' }),
    });
    assert.equal(res.status, 201);
    const body: any = await res.json();
    assert.equal(body.email, 'ada@example.com');
    assert.equal(body.name, 'Ada');
  });
});

test('валідація відхиляє: POST з невалідним email -> 400 зі списком полів', async () => {
  await withServer([UserController], async (base) => {
    const res = await fetch(`${base}/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', name: 'Ada' }),
    });
    assert.equal(res.status, 400);

    const text = await res.text();
    assert.match(text, /email/); // тіло відповіді містить назву поля

    const body = JSON.parse(text);
    assert.ok(Array.isArray(body.errors), 'errors має бути списком');
    const emailError = body.errors.find((e: any) => e.field === 'email');
    assert.ok(emailError, 'у списку є поле email');
    assert.ok(emailError.constraints, 'із причиною');
  });
});

test('валідація пропускає: у метод приходить екземпляр CreateUserDto', async () => {
  let captured: unknown;

  @Controller('capture')
  @Injectable()
  class CaptureController {
    @Post()
    create(@Body() dto: CreateUserDto) {
      captured = dto;
      return { ok: true };
    }
  }

  await withServer([CaptureController], async (base) => {
    const res = await fetch(`${base}/capture`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'grace@example.com', name: 'Grace', age: 30 }),
    });
    assert.equal(res.status, 201);
  });

  assert.ok(captured instanceof CreateUserDto, 'body має бути екземпляром DTO, а не plain-об\'єктом');
  assert.equal((captured as CreateUserDto).email, 'grace@example.com');
});

test('контейнер із частини 1 задіяно: контролер і граф ділять один синглтон', async () => {
  await withServer([UserController], async (_base, container) => {
    const controller = container.resolve<UserController>(UserController);
    const service = container.resolve<UsersService>(UsersService);

    // Той самий екземпляр сервісу, що його вписали в контролер через конструктор.
    assert.equal((controller as any).users, service);
  });
});
