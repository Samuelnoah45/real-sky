import { ValueTransformer } from 'typeorm';

// Postgres returns NUMERIC columns as strings; this keeps them as numbers in the app.
export const numericTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | null) => (value === null || value === undefined ? value : Number(value)),
};
