import 'reflect-metadata';
import { Container } from './container';
import { Application } from './dispatcher';
import { UserController, WhoamiController } from './example/user.controller';
import { AuthGuard } from './guards/auth.guard';
import { LoggingInterceptor } from './interceptors/logging.interceptor';
import { ExceptionFilter } from './filters/exception.filter';
import { ExecutionContext, Middleware } from './interfaces';
import { RequestContext } from './context/request-context';

/**
 * Демонстраційна middleware: найперший етап циклу. Лише пише в лог, що запит
 * увійшов, — і вже тут доступний requestId зі сховища (його поклав диспетчер
 * ще до middleware).
 */
class RequestLogMiddleware implements Middleware {
  use(ctx: ExecutionContext): void {
    console.log(`[${RequestContext.getRequestId()}] -> ${ctx.method} ${ctx.path}`);
  }
}

/**
 * Точка входу демо-застосунку з повним життєвим циклом.
 *
 *   npm start
 *   curl -si localhost:3000/users/1        -H 'Authorization: Bearer demo'
 *   curl -si localhost:3000/whoami         -H 'Authorization: Bearer demo'
 *   curl -si localhost:3000/users/1        # без Authorization -> 403
 *   curl -X POST localhost:3000/users -H 'Authorization: Bearer demo' \
 *        -H 'content-type: application/json' -d '{"email":"a@b.co","name":"Ann"}'
 */
async function bootstrap() {
  const container = new Container();
  const app = new Application(container, [UserController, WhoamiController], {
    middlewares: [new RequestLogMiddleware()],
    guards: [new AuthGuard()],
    interceptors: [new LoggingInterceptor()],
    filter: new ExceptionFilter(),
  });

  const port = Number(process.env.PORT ?? 3000);
  const { port: actualPort } = await app.listen(port);
  console.log(`mini-nest слухає http://localhost:${actualPort}`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
