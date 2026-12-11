// main.ts — entry point. Creates the Nest app from AppModule and starts listening.
import "reflect-metadata"; // lets Nest read the types of constructor params (needed for DI)
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: "http://localhost:3000" }); // allow our Next.js site
  const port = Number(process.env.PORT ?? 4100);
  await app.listen(port);
  console.log(`QRun API on http://localhost:${port}`);
}
bootstrap();
