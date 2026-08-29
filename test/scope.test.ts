import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Container } from '../src/container';

@Injectable()
class SingletonService {}

@Injectable({ scope: 'transient' })
class TransientService {}

test('singleton (за замовчуванням) — той самий екземпляр на контейнер', () => {
  const container = new Container();
  assert.equal(
    container.resolve(SingletonService),
    container.resolve(SingletonService),
  );
});

test('transient — новий екземпляр на кожен resolve', () => {
  const container = new Container();
  assert.notEqual(
    container.resolve(TransientService),
    container.resolve(TransientService),
  );
});
