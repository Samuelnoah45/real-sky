import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve, sep } from 'node:path';

// Where private files are kept. Swap the provider for an S3 one when object storage is set up.
export abstract class FileStorage {
  abstract save(key: string, content: Buffer): Promise<void>;
  abstract read(key: string): Promise<Buffer>;
  abstract remove(key: string): Promise<void>;
}

// Keeps files in a folder on the API's own disk, outside anything a web server hands out.
@Injectable()
export class DiskStorage extends FileStorage {
  private readonly root: string;

  constructor(config: ConfigService) {
    super();
    this.root = resolve(config.get('FILE_STORAGE_DIR') || 'storage');
  }

  async save(key: string, content: Buffer) {
    const path = this.path(key);
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await writeFile(path, content, { flag: 'wx', mode: 0o600 });
  }

  read(key: string) {
    return readFile(this.path(key));
  }

  async remove(key: string) {
    await unlink(this.path(key)).catch(() => undefined);
  }

  private path(key: string) {
    const path = resolve(this.root, key);
    if (isAbsolute(key) || !path.startsWith(this.root + sep)) throw new Error('File key outside the storage folder');
    return path;
  }
}
