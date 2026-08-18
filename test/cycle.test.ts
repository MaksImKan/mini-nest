import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Inject } from '../src/decorators/inject';
import { Container, CircularDependencyError } from '../src/container';

// A -> B -> A. Ребра будуємо через токени, щоб цикл не впирався в TDZ
// метаданих (тип, оголошений нижче, у момент декорування ще не існує).
const A_TOKEN = Symbol('A');
const B_TOKEN = Symbol('B');

@Injectable()
class A {
  constructor(@Inject(B_TOKEN) readonly b: unknown) {}
}

@Injectable()
class B {
  constructor(@Inject(A_TOKEN) readonly a: unknown) {}
}

test('цикл кидає помилку з усім ланцюгом (A -> B -> A)', () => {
  const container = new Container();
  container.register(A_TOKEN, A);
  container.register(B_TOKEN, B);

  assert.throws(
    () => container.resolve(A_TOKEN),
    (err: unknown) => {
      assert.ok(err instanceof CircularDependencyError);
      assert.ok(!(err instanceof RangeError), 'не має бути RangeError переповнення стека');
      assert.match((err as Error).message, /A -> B -> A/);
      return true;
    },
  );
});
