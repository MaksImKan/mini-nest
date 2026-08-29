import { Injectable } from '../decorators/injectable';
import { Controller } from '../decorators/controller';
import { Get, Post } from '../decorators/methods';
import { Body, Param, Query } from '../decorators/params';
import { UseGuards, UseInterceptors } from '../decorators/use';
import { CreateUserDto, CreateUserSchema } from '../dto/create-user.dto';
import { ZodValidationPipe } from '../pipes/zod-validation.pipe';
import { AuthGuard } from '../guards/auth.guard';
import { LoggingInterceptor } from '../interceptors/logging.interceptor';
import { UsersService } from '../services/users.service';

/**
 * Контролер користувачів. `@Controller('users')` дає базовий шлях, `@Injectable()`
 * дозволяє контейнеру створити його разом із графом залежностей
 * (`UsersService` -> `UsersRepository`).
 *
 * Валідація тіла — на Zod: `@Body(new ZodValidationPipe(CreateUserSchema))`.
 * Pipe спрацює безпосередньо перед передачею аргумента в метод; невалідне тіло
 * перетвориться на 400 у фільтрі.
 *
 * Guard і interceptor прив'язані САМЕ до цього контролера через
 * `@UseGuards`/`@UseInterceptors`, а не глобально на всі маршрути.
 */
@UseInterceptors(new LoggingInterceptor())
@UseGuards(new AuthGuard())
@Controller('users')
@Injectable()
export class UserController {
  constructor(private readonly users: UsersService) {}

  // GET /users/:id — id окремим аргументом через @Param; відсутній -> NotFoundError -> 404.
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.users.findOne(Number(id));
  }

  // GET /users?limit=5 — limit окремим аргументом через @Query.
  @Get()
  list(@Query('limit') limit: string) {
    const parsed = Number(limit) || 10;
    return { limit: parsed, items: this.users.list(parsed) };
  }

  // POST /users — тіло валідується Zod-pipe і приходить уже як провалідований об'єкт.
  @Post()
  create(@Body(new ZodValidationPipe(CreateUserSchema)) dto: CreateUserDto) {
    return this.users.create(dto);
  }
}

/**
 * Окремий контролер для демонстрації AsyncLocalStorage. `GET /whoami` доходить
 * до сервісу, той — до репозиторія, і найглибший рівень повертає requestId,
 * прочитаний зі сховища. Той самий id клієнт бачить у заголовку `X-Request-Id`.
 */
@UseInterceptors(new LoggingInterceptor())
@UseGuards(new AuthGuard())
@Controller('whoami')
@Injectable()
export class WhoamiController {
  constructor(private readonly users: UsersService) {}

  @Get()
  whoami() {
    return { requestId: this.users.whoami() };
  }
}
