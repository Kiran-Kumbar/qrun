// health.controller.ts — GET /health: is the API up, and can it reach Postgres and Redis?
import { Controller, Get } from "@nestjs/common";
import { DbService } from "./infra/db.service";
import { QueueService } from "./infra/queue.service";

@Controller("health")
export class HealthController {
  constructor(private db: DbService, private queue: QueueService) {}

  @Get()
  async check() {
    await this.db.query("SELECT 1");
    await this.queue.ping();
    return { ok: true };
  }
}
