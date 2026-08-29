import { CanActivate, ExecutionContext } from '../interfaces';

/**
 * Найпростіший guard автентифікації: пропускає лише запити, у яких є заголовок
 * `Authorization`. Немає заголовка -> `false` -> диспетчер віддасть 403 і
 * **не викличе обробник**.
 *
 * Guard навмисно нічого не повертає, крім boolean: він вирішує «пускати чи ні»
 * до валідації й до самого виклику. Змінити відповідь — не його робота (це вміє
 * interceptor). У реальному застосунку тут була б перевірка токена; логіку
 * перевірки винесено в окремий метод, щоб її було легко замінити.
 */
export class AuthGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const header = ctx.getHeader('authorization');
    return this.isValid(header);
  }

  /** true, якщо заголовок присутній і непорожній. Точку розширення лишено навмисно. */
  protected isValid(authorization: string | undefined): boolean {
    return typeof authorization === 'string' && authorization.trim().length > 0;
  }
}
