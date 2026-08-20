import { IsEmail, IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

/**
 * DTO створення користувача з правилами валідації.
 *
 * Правила — це декоратори полів `class-validator`. Диспетчер спершу зробить
 * `plainToInstance(CreateUserDto, body)`, потім `validate(instance)`; якщо
 * якесь правило не виконано — клієнт отримає 400 зі списком полів і причин,
 * а в метод потрапить уже екземпляр саме цього класу.
 */
export class CreateUserDto {
  @IsEmail({}, { message: 'email має бути коректною поштою' })
  email!: string;

  @IsString()
  @MinLength(2, { message: 'name має містити щонайменше 2 символи' })
  name!: string;

  @IsOptional()
  @IsInt({ message: 'age має бути цілим числом' })
  @Min(0)
  @Max(150)
  age?: number;
}
