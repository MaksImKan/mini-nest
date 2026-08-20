import { Injectable } from '../decorators/injectable';
import { Controller } from '../decorators/controller';
import { Get, Post } from '../decorators/methods';
import { Body, Param, Query } from '../decorators/params';
import { CreateUserDto } from '../dto/create-user.dto';
import { UsersService } from './users.service';

/**
 * Контролер користувачів. Два декоратори на класі водночас:
 *   - `@Controller('users')` — базовий шлях у метаданих;
 *   - `@Injectable()` — щоб контейнер умів його створити й вписати залежності.
 *
 * `UsersService` приходить через конструктор — його створює той самий контейнер,
 * що й решту графа, тож це той самий синглтон.
 */
@Controller('users')
@Injectable()
export class UserController {
  constructor(private readonly users: UsersService) {}

  // GET /users/:id — id приходить окремим аргументом через @Param, а не з req.
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.users.findOne(Number(id)) ?? { id: Number(id) };
  }

  // GET /users?limit=5 — значення limit приходить окремим аргументом через @Query.
  @Get()
  list(@Query('limit') limit: string) {
    return { limit: Number(limit), items: this.users.list(Number(limit) || 10) };
  }

  // POST /users — тіло валідується у ValidationPipe і приходить як екземпляр DTO.
  @Post()
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }
}
