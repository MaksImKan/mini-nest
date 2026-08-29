import 'reflect-metadata';

export { Injectable, InjectableOptions, Scope, isInjectable, getScope } from './decorators/injectable';
export { Inject, Token, getInjectTokens } from './decorators/inject';
export { Container, Constructor, CircularDependencyError, ResolutionError } from './container';
export * as tokens from './tokens';

// --- частина 2: HTTP-шар ---
export { Controller, isController, getControllerPrefix } from './decorators/controller';
export { Get, Post, HttpMethod, RouteDefinition, getRoutes } from './decorators/methods';
export { Body, Param, Query, ParamType, ParamMetadata, getParamsMetadata } from './decorators/params';
export {
  UseGuards,
  UseInterceptors,
  getRouteGuards,
  getRouteInterceptors,
} from './decorators/use';
export { buildRoutes, matchRoute, CompiledRoute, RouteMatch } from './router';
export { Application, ApplicationOptions } from './dispatcher';

// --- частина 3: життєвий цикл (middleware → guard → interceptor → pipe → handler → filter) ---
export {
  ExecutionContext,
  Middleware,
  CanActivate,
  MiniInterceptor,
  PipeTransform,
  ArgumentMetadata,
  ExceptionFilterContract,
  HttpResponseShape,
} from './interfaces';
export {
  RequestContext,
  RequestStore,
  resolveRequestId,
  REQUEST_ID_HEADER,
} from './context/request-context';
export { NotFoundError, ForbiddenError } from './errors';
export { AuthGuard } from './guards/auth.guard';
export { LoggingInterceptor, LogSink } from './interceptors/logging.interceptor';
export { ZodValidationPipe, ValidationError, FieldError, z } from './pipes/zod-validation.pipe';
export { ExceptionFilter, ErrorSink } from './filters/exception.filter';
export { CreateUserSchema, CreateUserDto } from './dto/create-user.dto';
export { UsersService } from './services/users.service';
export { UsersRepository, User } from './services/users.repository';
