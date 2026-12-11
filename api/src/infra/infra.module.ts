// infra.module.ts — shared infrastructure (database + queue).
// @Global means every other module can use DbService/QueueService without importing this.
import { Global, Module } from "@nestjs/common";
import { DbService } from "./db.service";
import { QueueService } from "./queue.service";

@Global()
@Module({
  providers: [DbService, QueueService],
  exports: [DbService, QueueService],
})
export class InfraModule {}
