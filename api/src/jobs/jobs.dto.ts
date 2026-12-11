// jobs.dto.ts — what a valid request looks like (DTO = Data Transfer Object).
import { BadRequestException, PipeTransform } from "@nestjs/common";
import { z } from "zod";

export const CreateJobSchema = z.object({
  circuit: z.enum(["coin", "bell", "ghz"]),
  shots: z.number().int().min(1).max(10000),
});
export type CreateJobDto = z.infer<typeof CreateJobSchema>;

// A Pipe checks/transforms input BEFORE the controller method gets it.
// Bad input -> 400 Bad Request, and our code never sees it.
export class ZodPipe implements PipeTransform {
  constructor(private schema: z.ZodType) {}
  transform(value: unknown) {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException({ error: "invalid input", details: parsed.error.issues });
    }
    return parsed.data;
  }
}

export const JobIdSchema = z.uuid();
