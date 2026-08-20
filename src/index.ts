import 'reflect-metadata';

export { Injectable, InjectableOptions, Scope, isInjectable, getScope } from './decorators/injectable';
export { Inject, Token, getInjectTokens } from './decorators/inject';
export { Container, Constructor, CircularDependencyError, ResolutionError } from './container';
export * as tokens from './tokens';

// --- частина 2: HTTP-шар ---
export { Controller, isController, getControllerPrefix } from './decorators/controller';
export { Get, Post, HttpMethod, RouteDefinition, getRoutes } from './decorators/methods';
export { Body, Param, Query, ParamType, ParamMetadata, getParamsMetadata } from './decorators/params';
export { buildRoutes, matchRoute, CompiledRoute, RouteMatch } from './router';
export { Application } from './dispatcher';
export { ValidationPipe, ValidationError, FieldError } from './pipes/validation.pipe';
