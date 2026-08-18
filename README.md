# mini-nest — частина 1: IoC-контейнер

Власний IoC-контейнер, який робить те саме, що NestJS під капотом: читає
метадані типів із конструктора й сам рекурсивно збирає граф залежностей.
Жодних чужих контейнерів — усе руками поверх `reflect-metadata`.

Це частина 1 з 3. Далі: Лекція 7 — контролери й DTO, Лекція 8 — pipes,
guards, interceptors, фільтри. Код структуровано так, щоб було не соромно
розширювати.

## Що вміє

- `@Injectable({ scope })` — позначає клас як провайдер.
- Резолв за `design:paramtypes` — типи параметрів конструктора беруться з
  метаданих, залежності створюються рекурсивно.
- `@Inject(token)` — явний токен (`Symbol`/рядок) там, де типу недостатньо
  (інтерфейси в рантаймі не існують).
- Скоупи: `singleton` (один екземпляр на контейнер, за замовчуванням) і
  `transient` (новий на кожен `resolve`).
- Детекція циклів: `A -> B -> A` кидає `CircularDependencyError` із повним
  ланцюгом, а не `RangeError: Maximum call stack size exceeded`.

## Структура

| Файл                          | Призначення                          |
| ----------------------------- | ------------------------------------ |
| `src/decorators/injectable.ts`| декоратор `@Injectable()`            |
| `src/decorators/inject.ts`    | параметр-декоратор `@Inject(token)`  |
| `src/container.ts`            | сам контейнер                        |
| `src/tokens.ts`              | символи-токени                       |
| `test/`                      | тести                                |

## Як запустити

Потрібен Node.js 18+ (тести — на вбудованому `node:test`).

```bash
npm install
npm test        # pretest збере проєкт через tsc, далі node --test
```

`npm test` спершу компілює проєкт справжнім `tsc` у `dist/`, а потім ганяє
скомпільовані тести. Так і має бути (див. нижче — чому саме `tsc`).

У Docker (образ переносимо з ДЗ #5):

```bash
docker compose run --rm api npm test
```

## Приклад

```ts
import 'reflect-metadata';
import { Injectable, Inject, Container } from './src';
import { CONFIG } from './src/tokens';

@Injectable()
class Logger {}

@Injectable()
class Db {
  constructor(readonly logger: Logger) {}       // резолв за типом
}

@Injectable()
class App {
  constructor(
    readonly db: Db,                             // резолв за типом
    @Inject(CONFIG) readonly config: unknown,    // резолв за токеном
  ) {}
}

const container = new Container();
container.registerValue(CONFIG, { url: 'postgres://…' });

const app = container.resolve(App);              // граф зібрано рекурсивно
```

## Як це працює

Магії немає. Коли на класі стоїть **хоч один** декоратор (у нас це
`@Injectable()`) і в `tsconfig.json` увімкнено `emitDecoratorMetadata`,
компілятор TypeScript додає у вихідний код виклик
`Reflect.metadata("design:paramtypes", [Тип1, Тип2, …])` — тобто **записує
типи параметрів конструктора в метадані класу**. Це видно у скомпільованому
`.js`: поряд із класом з'являється `__metadata("design:paramtypes", [Logger])`.

Контейнер у `resolve` читає рівно ці метадані:

```ts
Reflect.getMetadata('design:paramtypes', ctor); // -> [Logger, Db, …]
```

і для кожного типу викликає `resolve` рекурсивно, поки не дійде до листків
графа, після чого викликає `new ctor(...залежності)`.

Два запобіжники, які випливають із того, як влаштовані метадані:

1. **Без `emitDecoratorMetadata` не буде нічого.** Прибери цей прапорець —
   і `design:paramtypes` просто не з'явиться в коді, `getMetadata` поверне
   `undefined`, а контейнер не знатиме, що передавати в конструктор. Так
   само нічого не буде на класі **без жодного декоратора**: метадані емітяться
   лише для декорованих класів, навіть коли прапорець увімкнено. Саме тому
   `@Injectable()` обов'язковий — це не «маркер для краси», а тригер емісії
   метаданих. По суті сам декоратор — це два рядки `Reflect.defineMetadata`.

2. **Інтерфейси стираються до `Object`.** Інтерфейс існує лише під час
   компіляції; у метаданих замість нього опиняється `Object`. Тому для
   залежностей-інтерфейсів (і примітивів) типу недостатньо — потрібен явний
   `@Inject(token)`, який каже контейнеру резолвити за токеном, а не за типом.
   Контейнер це ловить: якщо тип параметра — `Object`, а `@Inject` немає, він
   кидає зрозумілу помилку замість того, щоб мовчки підставити не те.

### Чому `tsc`, а не vitest/tsx

`emitDecoratorMetadata` — фіча саме компілятора TypeScript. Швидкі раннери
на esbuild/swc (vitest, tsx) за замовчуванням **не** емітять
`design:paramtypes`, тож граф просто не зібрався б. Тому проєкт компілюється
справжнім `tsc`, а тести виконуються вбудованим `node:test` на
скомпільованому коді — жодних важких залежностей, метадані гарантовано на місці.
