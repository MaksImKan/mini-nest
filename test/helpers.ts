import type { Server } from 'node:http';
import { Container } from '../src/container';
import { Application, ApplicationOptions } from '../src/dispatcher';
import { Constructor } from '../src/container';

/**
 * Піднімає застосунок на випадковому порту, віддає базовий URL і контейнер у
 * колбек і гарантовано гасить сервер після — щоб тести не лишали висіти порти.
 */
export async function withServer(
  controllers: Constructor[],
  options: ApplicationOptions,
  fn: (base: string, container: Container) => Promise<void>,
): Promise<void> {
  const container = new Container();
  const app = new Application(container, controllers, options);
  const { server, port } = await app.listen(0);
  try {
    await fn(`http://localhost:${port}`, container);
  } finally {
    await new Promise<void>((resolve) => (server as Server).close(() => resolve()));
  }
}
