// jobs.service.ts — the BUSINESS LOGIC for jobs.
// No HTTP stuff here (no req/res). That makes it easy to reuse and to test.
import { Injectable, NotFoundException } from "@nestjs/common";
import { DbService } from "../infra/db.service";
import { QueueService } from "../infra/queue.service";
import { CreateJobDto } from "./jobs.dto";

@Injectable()
export class JobsService {
  // Dependency Injection: Nest sees we need DbService and QueueService and passes them in.
  constructor(private db: DbService, private queue: QueueService) {}

  async create(workspaceId: number, dto: CreateJobDto) {
    // 1. Save in Postgres first (status = queued). Postgres is the source of truth.
    const [job] = await this.db.query(
      `INSERT INTO jobs (workspace_id, circuit, shots)
       VALUES ($1, $2, $3)
       RETURNING id, circuit, shots, status, created_at`,
      [workspaceId, dto.circuit, dto.shots],
    );

    // 2. Then push its id to the Redis queue so a worker picks it up.
    await this.queue.enqueue(job.id);

    // 3. Tell this workspace's open browsers "a new job is queued" (other tabs update too).
    await this.queue.publish({ jobId: job.id, workspaceId, type: "status", status: "queued" });

    return { ...job, position: await this.queue.length() };
  }

  // This workspace's jobs, newest first (uses our (workspace_id, created_at) index).
  list(workspaceId: number) {
    return this.db.query(
      `SELECT id, circuit, shots, status, result, error, created_at, started_at, finished_at
       FROM jobs
       WHERE workspace_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [workspaceId],
    );
  }

  // One job, but ONLY if it belongs to this workspace.
  async get(workspaceId: number, id: string) {
    const [job] = await this.db.query(
      `SELECT * FROM jobs WHERE id = $1 AND workspace_id = $2`,
      [id, workspaceId],
    );
    // Same 404 whether the job doesn't exist or belongs to another team,
    // so a team can't even learn that another team's job exists.
    if (!job) throw new NotFoundException("job not found");
    return job;
  }
}
