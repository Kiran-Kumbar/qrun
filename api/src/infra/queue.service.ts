// queue.service.ts — the Redis job queue.
// The queue is just a Redis LIST named "qrun:jobs".
// API pushes job ids on one end (LPUSH); workers pop from the other end (BRPOP).
// That gives first-in, first-out order.
import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Redis } from "ioredis";

export const QUEUE_KEY = "qrun:jobs";
export const EVENTS_CHANNEL = "qrun:events"; // pub/sub channel for live updates

@Injectable()
export class QueueService implements OnModuleDestroy {
  private redis = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379");

  // We only put the job ID in the queue, not the whole job.
  // The full job lives in Postgres (source of truth); the worker reads it from there.
  async enqueue(jobId: string): Promise<void> {
    await this.redis.lpush(QUEUE_KEY, jobId);
  }

  // Live event (same channel the Python worker publishes to).
  async publish(event: object): Promise<void> {
    await this.redis.publish(EVENTS_CHANNEL, JSON.stringify(event));
  }

  length(): Promise<number> {
    return this.redis.llen(QUEUE_KEY);
  }

  ping() {
    return this.redis.ping();
  }

  async onModuleDestroy() {
    await this.redis.quit();
  }
}
