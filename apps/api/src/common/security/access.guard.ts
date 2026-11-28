import { type CanActivate, type ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ModuleKey } from '@fnb/contracts';
import type { FastifyRequest } from 'fastify';
import { ApiError } from '../http/api-error.js';
import { ACCESS_RULE, type AccessRule, REQUIRED_MODULE } from './access.js';
import { isUuid } from './crypto.js';
import { canAccessBranch } from './principal.js';
import { PrincipalService } from '../../modules/auth/principal.service.js';

/**
 * Global guard: authentication, permission, module and branch checks.
 * Authorization is enforced HERE (and again by Postgres RLS), never in the
 * web front-ends' middleware (cf. CVE-2025-29927).
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger(AccessGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly principals: PrincipalService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true; // sockets authenticate in the gateway handshake
    const targets = [context.getHandler(), context.getClass()];
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS_RULE, targets);
    if (!rule) {
      this.logger.error(
        `Route ${context.getClass().name}.${context.getHandler().name} has no access rule`,
      );
      throw ApiError.forbidden();
    }
    if (rule.kind === 'public') return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const principal = await this.principals.authenticate(request.headers.authorization);
    request.principal = principal;

    const requiredModule = this.reflector.getAllAndOverride<ModuleKey | undefined>(
      REQUIRED_MODULE,
      targets,
    );
    if (requiredModule && !principal.enabledModules.has(requiredModule)) {
      throw new ApiError(403, 'module_disabled', { meta: { module: requiredModule } });
    }
    if (rule.kind === 'permissions') {
      const has = (p: (typeof rule.permissions)[number]) => principal.permissions.has(p);
      const allowed =
        rule.match === 'any' ? rule.permissions.some(has) : rule.permissions.every(has);
      if (!allowed) throw ApiError.forbidden();
    }

    const params = request.params as Record<string, string | undefined> | undefined;
    const branchId = params?.branchId;
    if (branchId !== undefined) {
      if (!isUuid(branchId)) throw ApiError.notFound();
      if (!canAccessBranch(principal, branchId)) throw ApiError.forbidden('branch_forbidden');
    }
    return true;
  }
}
