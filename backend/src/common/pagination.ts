import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class PageQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 25;

  @IsOptional()
  @IsString()
  q?: string;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number };
}

export function toPage<T>(data: T[], total: number, query: PageQueryDto): Page<T> {
  return { data, meta: { page: query.page, pageSize: query.pageSize, total } };
}

export const sortDirection = (sort: string | undefined): 'ASC' | 'DESC' => (sort?.startsWith('-') ? 'DESC' : 'ASC');
export const sortField = (sort: string | undefined) => sort?.replace(/^-/, '');
export { IsIn };
