// workspace.guard.ts — "which tenant is calling?"
// A Guard runs BEFORE the controller. If it says no, the controller never runs.
// Every request must send the header  x-workspace: team-a
// (In a real product this would come from a login token, not a plain header.)
import {
  CanActivate, ExecutionContext, ForbiddenException, Injectable,
  UnauthorizedException, createParamDecorator,
} from "@nestjs/common";
import { DbService } from "../infra/db.service";

@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private db: DbService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const name = req.header("x-workspace");
    if (!name) throw new UnauthorizedException("x-workspace header is required");

    const rows = await this.db.query("SELECT id FROM workspaces WHERE name = $1", [name]);
    if (rows.length === 0) throw new ForbiddenException("unknown workspace");

    req.workspaceId = rows[0].id; // routes after this can trust it
    return true;
  }
}

// @WorkspaceId() in a controller method = "give me the id the guard found".
export const WorkspaceId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): number => ctx.switchToHttp().getRequest().workspaceId,
);
