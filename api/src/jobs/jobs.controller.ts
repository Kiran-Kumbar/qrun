// jobs.controller.ts — the HTTP layer: maps URLs to service methods. No business logic here.
import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { WorkspaceGuard, WorkspaceId } from "../workspaces/workspace.guard";
import { CreateJobDto, CreateJobSchema, JobIdSchema, ZodPipe } from "./jobs.dto";
import { JobsService } from "./jobs.service";

@Controller("jobs")         // all routes here start with /jobs
@UseGuards(WorkspaceGuard)  // every route needs a valid x-workspace header
export class JobsController {
  constructor(private jobs: JobsService) {}

  // POST /jobs -> 202 Accepted: "got it, it will run soon".
  // We do NOT wait for the job to finish — that could take a long time.
  @Post()
  @HttpCode(202)
  create(@WorkspaceId() ws: number, @Body(new ZodPipe(CreateJobSchema)) dto: CreateJobDto) {
    return this.jobs.create(ws, dto);
  }

  // GET /jobs -> job history for this workspace
  @Get()
  list(@WorkspaceId() ws: number) {
    return this.jobs.list(ws);
  }

  // GET /jobs/:id -> one job
  @Get(":id")
  get(@WorkspaceId() ws: number, @Param("id", new ZodPipe(JobIdSchema)) id: string) {
    return this.jobs.get(ws, id);
  }
}
