import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { validateEnv } from './env.validation';

/**
 * Root module. It doesn't do anything itself — it just "glues"
 * the feature modules together. Each module encapsulates its own domain slice.
 */
@Module({
  imports: [
    // Reads .env, makes ConfigService available everywhere (global: true),
    // and validates the result — an invalid/missing var fails at boot
    // instead of at the first request that needed it.
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // Global default; routes that need a tighter limit (login) override it
    // with @Throttle(...).
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }]),
    // JSON logs with a request id on every line, for tracing a request
    // across log entries. redact strips credentials so they never end up in
    // log storage: the auth cookie (sent on every request, issued on login),
    // any Authorization header, and the password field.
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        pinoHttp: {
          // pino-http's default id is a per-process counter that restarts at 1,
          // so ids would collide across restarts in the same log file.
          genReqId: () => randomUUID(),
          redact: [
            'req.headers.cookie',
            'res.headers["set-cookie"]',
            'req.headers.authorization',
            'req.body.password',
          ],
          // In dev, also write to apps/api/logs/api.log so tools outside this
          // process (the logs-mcp server) can read them. Prod stays stdout-only.
          ...(config.get<string>('NODE_ENV') !== 'production' && {
            transport: {
              targets: [
                { target: 'pino/file', options: { destination: 1 } },
                { target: 'pino/file', options: { destination: 'logs/api.log', mkdir: true } },
              ],
            },
          }),
        },
      }),
    }),
    PrismaModule,
    UsersModule,
    AuthModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
