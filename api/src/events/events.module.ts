// events.module.ts — the "live updates" domain.
import { Module } from "@nestjs/common";
import { EventsGateway } from "./events.gateway";

@Module({ providers: [EventsGateway] })
export class EventsModule {}
