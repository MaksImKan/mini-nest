import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Container } from '../src/container';

// Порядок оголошення C -> B -> A: кожен залежить від оголошеного раніше,
// тож design:paramtypes проставляється без проблем TDZ.
@Injectable()
class C {
  readonly value = 42;
}

@Injectable()
class B {
  constructor(readonly c: C) {}
}

@Injectable()
class A {
  constructor(readonly b: B) {}
}

test('рекурсивно збирає граф A -> B -> C із живим C усередині', () => {
  const container = new Container();
  const a = container.resolve<A>(A);

  assert.ok(a instanceof A);
  assert.ok(a.b instanceof B, 'B має бути створено');
  assert.ok(a.b.c instanceof C, 'C має бути живим усередині ланцюга');
  assert.equal(a.b.c.value, 42);
});
