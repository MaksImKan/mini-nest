import { Injectable } from '../decorators/injectable';
import { NotFoundError } from '../errors';
import { CreateUserDto } from '../dto/create-user.dto';
import { User, UsersRepository } from './users.repository';

/**
 * Сервіс — середній рівень (контролер -> **сервіс** -> репозиторій). Бізнес-
 * логіка чиста: коли ресурсу немає, кидає доменну `NotFoundError`, а не «404».
 * Перетворення на статус-код — робота exception-фільтра.
 *
 * Репозиторій приходить через конструктор — його створює той самий контейнер із
 * частини 1. requestId, навпаки, НЕ інжектиться: він живе в AsyncLocalStorage і
 * дістається зі сховища вже під час запиту (див. репозиторій).
 */
@Injectable()
export class UsersService {
  constructor(private readonly repo: UsersRepository) {}

  findOne(id: number): User {
    const user = this.repo.findById(id);
    if (!user) {
      throw new NotFoundError(`Користувача #${id} не знайдено`);
    }
    return user;
  }

  list(limit: number): User[] {
    return this.repo.findAll(limit);
  }

  create(dto: CreateUserDto): User {
    return this.repo.insert(dto);
  }

  /**
   * Демонстрація ALS: сервіс питає найглибший рівень, який requestId той бачить.
   * У сигнатурі — жодного id; він приходить зі сховища на два поверхи нижче.
   */
  whoami(): string {
    return this.repo.currentRequestId();
  }
}
