// app.module.ts — the root module. It just lists the feature modules.
// Reading this file tells you the whole shape of the app.
import { Module } from "@nestjs/common";
import { InfraModule } from "./infra/infra.module";
import { WorkspacesModule } from "./workspaces/workspaces.module";
import { JobsModule } from "./jobs/jobs.module";
import { EventsModule } from "./events/events.module";
import { HealthController } from "./health.controller";

@Module({
  imports: [InfraModule, WorkspacesModule, JobsModule, EventsModule],
  controllers: [HealthController],
})
export class AppModule {}
