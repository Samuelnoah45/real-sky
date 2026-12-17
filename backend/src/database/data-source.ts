import 'reflect-metadata';
import 'dotenv/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import { SnakeNamingStrategy } from '../common/snake-naming.strategy';

// Shared by the Nest app and the TypeORM CLI (npm run migration:*).
export function dataSourceOptions(env: NodeJS.ProcessEnv = process.env): DataSourceOptions {
  return {
    type: 'postgres',
    host: env.POSTGRES_HOST ?? 'localhost',
    port: Number(env.POSTGRES_PORT ?? 5432),
    username: env.POSTGRES_USER ?? 'realsky',
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DB ?? 'realsky',
    namingStrategy: new SnakeNamingStrategy(),
    entities: [__dirname + '/../**/*.entity.{ts,js}'],
    migrations: [__dirname + '/migrations/*.{ts,js}'],
    synchronize: env.DB_SYNCHRONIZE === 'true',
    migrationsRun: env.DB_MIGRATE_ON_START === 'true',
  };
}

export default new DataSource(dataSourceOptions());
