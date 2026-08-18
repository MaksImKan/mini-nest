import 'reflect-metadata';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Injectable } from '../src/decorators/injectable';
import { Inject } from '../src/decorators/inject';
import { Container, ResolutionError } from '../src/container';
import { CONFIG } from '../src/tokens';

// Інтерфейс існує лише в компіляції; у рантаймі стирається до Object.
interface AppConfig {
  url: string;
}

@Injectable()
class PostgresConfig implements AppConfig {
  readonly url = 'postgres://localhost:5432/mini_nest';
}

@Injectable()
class DbService {
  // Тип параметра — інтерфейс (стерто до Object), тому потрібен @Inject(token).
  constructor(@Inject(CONFIG) readonly config: AppConfig) {}
}

test('@Inject(token): залежність резолвиться за токеном, а не за типом', () => {
  const container = new Container();
  container.register(CONFIG, PostgresConfig); // Symbol.for('CONFIG') -> PostgresConfig

  const service = container.resolve<DbService>(DbService);

  assert.ok(service.config instanceof PostgresConfig);
  assert.equal(service.config.url, 'postgres://localhost:5432/mini_nest');
});

test('registerValue: під токеном можна віддати готове значення', () => {
  const container = new Container();
  const value: AppConfig = { url: 'sqlite://memory' };
  container.registerValue(CONFIG, value);

  const service = container.resolve<DbService>(DbService);

  assert.equal(service.config, value);
  assert.equal(service.config.url, 'sqlite://memory');
});

test('інтерфейс без @Inject дає зрозумілу помилку, а не мовчазний Object', () => {
  @Injectable()
  class BrokenService {
    // Немає @Inject, а тип-інтерфейс стерто до Object.
    constructor(readonly config: AppConfig) {}
  }

  const container = new Container();
  assert.throws(() => container.resolve(BrokenService), ResolutionError);
});
