import { Injectable } from '../decorators/injectable';
import { RequestContext } from '../context/request-context';
import { NotFoundError } from '../errors';

export interface User {
  id: number;
  email: string;
  name: string;
  age?: number;
}

/**
 * Репозиторій — найглибший рівень (контролер -> сервіс -> **репозиторій**).
 * Саме тут видно сенс AsyncLocalStorage: жоден метод не приймає `requestId`
 * параметром, але кожен дістає його зі сховища через `RequestContext`. Той
 * самий id, що диспетчер поклав на вершку запиту, доступний на два поверхи
 * нижче — без наскрізного прокидання аргументів.
 */
@Injectable()
export class UsersRepository {
  private readonly users: User[] = [
    { id: 1, email: 'linus@example.com', name: 'Linus' },
    { id: 42, email: 'ada@example.com', name: 'Ada' },
  ];
  private nextId = 100;

  findById(id: number): User | undefined {
    this.stamp(`findById(${id})`);
    return this.users.find((u) => u.id === id);
  }

  findAll(limit: number): User[] {
    this.stamp(`findAll(${limit})`);
    return this.users.slice(0, limit);
  }

  insert(data: Omit<User, 'id'>): User {
    this.stamp('insert');
    const user: User = { id: this.nextId++, ...data };
    this.users.push(user);
    return user;
  }

  /**
   * Повертає requestId поточного запиту, прочитаний зі сховища. Використовується
   * тестами ALS: значення, яке бачить цей найглибший виклик, має збігатися з
   * заголовком `X-Request-Id` у відповіді.
   */
  currentRequestId(): string {
    const id = RequestContext.getRequestId();
    this.stamp('currentRequestId');
    return id;
  }

  /**
   * Пише в лог дію разом із requestId зі сховища. Демонструє вимогу «сервіс на
   * два рівні глибше друкує той самий requestId» — id узято з контексту, а не з
   * параметра.
   */
  private stamp(action: string): void {
    console.log(`[${RequestContext.getRequestId()}] UsersRepository: ${action}`);
  }
}

export { NotFoundError };
