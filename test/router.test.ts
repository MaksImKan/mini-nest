import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Controller } from '../src/decorators/controller';
import { Get, Post } from '../src/decorators/methods';
import { Body, Param, Query } from '../src/decorators/params';
import { buildRoutes, matchRoute } from '../src/router';

@Controller('users')
class UsersController {
  @Get(':id')
  findOne(@Param('id') _id: string) {}

  @Get()
  list(@Query('limit') _limit: string) {}

  @Post()
  create(@Body() _body: unknown) {}
}

const routes = buildRoutes([UsersController]);

test('маршрути збираються з метаданих, а не з масиву шляхів', () => {
  // Три декоратори методів -> три маршрути. Нічого не хардкодилось.
  assert.equal(routes.length, 3);
});

test('префікс контролера склеюється зі шляхом методу', () => {
  const findOne = routes.find((r) => r.handlerName === 'findOne')!;
  assert.equal(findOne.fullPath, '/users/:id');
});

test('маршрут знаходиться за методом і шляхом; :id витягується', () => {
  const match = matchRoute(routes, 'GET', '/users/42');
  assert.ok(match, 'GET /users/42 має знайти маршрут');
  assert.equal(match!.route.handlerName, 'findOne');
  assert.equal(match!.pathParams.id, '42');
});

test('порядок декораторів: до моменту збору маршрутів мапа @Param вже на місці', () => {
  // Параметр-декоратор виконується раніше за декоратор методу, тож на етапі
  // buildRoutes мапа параметрів для findOne має бути заповнена.
  const findOne = routes.find((r) => r.handlerName === 'findOne')!;
  assert.deepEqual(findOne.params.get(0), { type: 'param', name: 'id' });

  const list = routes.find((r) => r.handlerName === 'list')!;
  assert.deepEqual(list.params.get(0), { type: 'query', name: 'limit' });
});

test('зайвий шлях не матчиться, а завершальний слеш ігнорується', () => {
  assert.equal(matchRoute(routes, 'GET', '/users/42/extra'), null);
  assert.ok(matchRoute(routes, 'GET', '/users/'), 'GET /users/ == /users');
});
