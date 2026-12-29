import { Module } from '@nestjs/common';
import { DiskStorage, FileStorage } from './file-storage';

@Module({
  providers: [{ provide: FileStorage, useClass: DiskStorage }],
  exports: [FileStorage],
})
export class FilesModule {}
