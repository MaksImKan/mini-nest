import { Injectable } from '../decorators/injectable';
import { CreateUserDto } from '../dto/create-user.dto';

export interface User {
  id: number;
  email: string;
  name: string;
  age?: number;
}

/**
 * Демонстраційний сервіс. Позначений `@Injectable()`, тож контейнер із
 * частини 1 створить його як синглтон і віддасть контролеру через конструктор.
 */
@Injectable()
export class UsersService {
  private readonly users: User[] = [
    { id: 42, email: 'ada@example.com', name: 'Ada' },
  ];
  private nextId = 100;

  findOne(id: number): User | undefined {
    return this.users.find((u) => u.id === id);
  }

  list(limit: number): User[] {
    return this.users.slice(0, limit);
  }

  create(dto: CreateUserDto): User {
    const user: User = { id: this.nextId++, ...dto };
    this.users.push(user);
    return user;
  }
}
