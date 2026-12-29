// Starts the API on an empty test database and signs up a small company to test with.
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request = require('supertest');
import { DataSource } from 'typeorm';

process.env.POSTGRES_DB = process.env.POSTGRES_TEST_DB ?? 'realsky_test';
process.env.DB_SYNCHRONIZE = 'false';
process.env.DB_MIGRATE_ON_START = 'false';
process.env.JWT_SECRET ??= 'e2e-only-secret-that-is-long-enough-123456';
process.env.APP_URL ??= 'http://localhost:5173';

// Receipts uploaded by the tests go to a folder of their own, which is deleted afterwards.
const FILES = mkdtempSync(join(tmpdir(), 'real-sky-test-'));
process.env.FILE_STORAGE_DIR = FILES;

const PASSWORD = 'Sky-test-2026';

export class TestApi {
  app: NestExpressApplication;
  db: DataSource;
  readonly tokens: Record<string, string> = {};
  readonly ids: Record<string, string> = {};

  async start() {
    // Imported after the env is set, because the data source reads it on load.
    const { AppModule } = await import('../src/app.module');
    const { configureApp } = await import('../src/main');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    this.app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(this.app);
    await this.app.init();
    this.db = this.app.get(DataSource);
    await this.db.dropDatabase();
    await this.db.runMigrations();
  }

  async stop() {
    await this.app?.close();
    rmSync(FILES, { recursive: true, force: true });
  }

  // Sends a form with a receipt, the way the browser does.
  async upload(who: string, path: string, expected: number, fields: Record<string, string | number>, file?: { content: Buffer; name?: string }) {
    const req = request(this.app.getHttpServer()).post(`/api${path}`).set({ Authorization: `Bearer ${this.tokens[who]}` });
    for (const [key, value] of Object.entries(fields)) req.field(key, String(value));
    if (file) req.attach('receipt', file.content, file.name ?? 'receipt.png');
    const res = await req;
    if (res.status !== expected) throw new Error(`${who} upload ${path}: expected ${expected}, got ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }

  // Downloads a file with everything the browser would see.
  download(who: string | null, path: string) {
    const req = request(this.app.getHttpServer()).get(`/api${path}`).buffer(true).parse((res, done) => {
      const parts: Buffer[] = [];
      res.on('data', (d: Buffer) => parts.push(d));
      res.on('end', () => done(null, Buffer.concat(parts)));
    });
    return who ? req.set({ Authorization: `Bearer ${this.tokens[who]}` }) : req;
  }

  // Sends a request as someone and checks the status, showing the body when it's wrong.
  async call(who: string, method: 'get' | 'post' | 'patch' | 'delete', path: string, expected: number, body?: object) {
    const req = request(this.app.getHttpServer())[method](`/api${path}`).set({ Authorization: `Bearer ${this.tokens[who]}` });
    const res = body ? await req.send(body) : await req;
    if (res.status !== expected) throw new Error(`${who} ${method} ${path}: expected ${expected}, got ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }

  async register(name: string, companyName: string) {
    const res = await request(this.app.getHttpServer()).post('/api/auth/register').send({ companyName, fullName: `${name} of ${companyName}`, email: `${name}@test.example`, password: PASSWORD });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    this.tokens[name] = res.body.accessToken;
    this.ids[name] = res.body.user.id;
  }

  async join(inviter: string, name: string, roleKey: string, place: object = {}) {
    const roles: { id: string; key: string }[] = await this.call(inviter, 'get', '/roles', 200);
    const invited = await this.call(inviter, 'post', '/users/invite', 201, { fullName: name, email: `${name}@test.example`, roleId: roles.find((r) => r.key === roleKey)!.id, ...place });
    const token = new URL(invited.inviteUrl).searchParams.get('token');
    const res = await request(this.app.getHttpServer()).post('/api/auth/invitation/accept').send({ token, password: PASSWORD });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    this.tokens[name] = res.body.accessToken;
    this.ids[name] = res.body.user.id;
  }
}

export const inHours = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
export const inDays = (n: number) => new Date(Date.now() + 3 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);

// A made-up picture that is different every time, so it never counts as the same receipt.
let made = 0;
export const receiptImage = () => ({ content: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`test receipt ${++made}`), Buffer.alloc(32)]) });
