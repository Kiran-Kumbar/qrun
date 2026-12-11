// events.gateway.ts — LIVE updates to the browser over WebSocket (Socket.IO).
//
// Flow:  Python worker --publish--> Redis channel "qrun:events"
//        --> this gateway (subscribed) --> Socket.IO room of that workspace --> browser
//
// Why Redis pub/sub in the middle? If we run 3 copies of the API, a browser is
// connected to only one of them. Every copy subscribes to Redis, so whichever copy
// holds the browser's connection receives the event and forwards it.
import { Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import {
  OnGatewayConnection, WebSocketGateway, WebSocketServer,
} from "@nestjs/websockets";
import { Redis } from "ioredis";
import type { Server, Socket } from "socket.io";
import { DbService } from "../infra/db.service";
import { EVENTS_CHANNEL } from "../infra/queue.service";

@WebSocketGateway({ cors: { origin: "http://localhost:3000" } })
export class EventsGateway implements OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  @WebSocketServer() server!: Server;
  private log = new Logger("Events");

  // A Redis connection in "subscribe mode" can't run other commands,
  // so the gateway gets its own dedicated connection.
  private sub = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");

  constructor(private db: DbService) {}

  // Browser connects with:  io("http://localhost:4100", { auth: { workspace: "team-a" } })
  // Same tenant check as the HTTP guard. Then it joins its workspace's "room",
  // so it only ever receives events for its own team.
  async handleConnection(client: Socket) {
    const name = client.handshake.auth?.workspace;
    const rows = name
      ? await this.db.query("SELECT id FROM workspaces WHERE name = $1", [name])
      : [];
    if (rows.length === 0) {
      client.emit("error", "unknown workspace");
      client.disconnect();
      return;
    }
    client.join(`ws:${rows[0].id}`);
  }

  async onModuleInit() {
    await this.sub.subscribe(EVENTS_CHANNEL);
    this.sub.on("message", (_channel, raw) => {
      try {
        const event = JSON.parse(raw);
        // Send ONLY to the room of the job's workspace (tenant isolation again).
        this.server.to(`ws:${event.workspaceId}`).emit("job-event", event);
      } catch {
        this.log.warn(`bad event ignored: ${raw}`);
      }
    });
  }

  async onModuleDestroy() {
    await this.sub.quit();
  }
}
