import { IsUUID } from 'class-validator';

export class AssignDto {
  // The user who will own the record.
  @IsUUID()
  userId: string;
}
