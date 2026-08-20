import 'reflect-metadata';
import { Container } from './container';
import { Application } from './dispatcher';
import { UserController } from './example/user.controller';

/**
 * Точка входу демонстраційного застосунку. Один контейнер на застосунок,
 * список контролерів — і сервер піднято поверх `node:http`.
 *
 *   npm start
 *   curl localhost:3000/users/42
 *   curl 'localhost:3000/users?limit=5'
 *   curl -X POST localhost:3000/users -H 'content-type: application/json' \
 *        -d '{"email":"ada@example.com","name":"Ada"}'
 */
async function bootstrap() {
  const container = new Container();
  const app = new Application(container, [UserController]);

  const port = Number(process.env.PORT ?? 3000);
  const { port: actualPort } = await app.listen(port);
  console.log(`mini-nest слухає http://localhost:${actualPort}`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
