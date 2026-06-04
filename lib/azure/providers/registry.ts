/**
 * Provider registry — the single place to look up database engine providers.
 */

import { PostgreSQLProvider } from './postgresql';
import { MySQLProvider } from './mysql';
import type { DatabaseProvider, DatabaseType } from './types';

const providers: Map<string, DatabaseProvider> = new Map();

const pgProvider = new PostgreSQLProvider();
const mysqlProvider = new MySQLProvider();

providers.set(pgProvider.resourceType, pgProvider);
providers.set(mysqlProvider.resourceType, mysqlProvider);

/** Look up a provider by its ARM resource type string. */
export function getProviderForResourceType(resourceType: string): DatabaseProvider | null {
  return providers.get(resourceType.toLowerCase()) ?? null;
}

/** Infer the correct provider from a full Azure resource ID. */
export function getProviderForResourceId(resourceId: string): DatabaseProvider {
  const lower = resourceId.toLowerCase();
  if (lower.includes('microsoft.dbforpostgresql')) return pgProvider;
  if (lower.includes('microsoft.dbformysql')) return mysqlProvider;
  throw new Error(`Unsupported database type in resource ID: ${resourceId}`);
}

/** Return every registered provider. */
export function getAllProviders(): DatabaseProvider[] {
  return Array.from(providers.values());
}

/** Get a provider by its DatabaseType enum value. */
export function getProviderByType(type: DatabaseType): DatabaseProvider {
  for (const p of providers.values()) {
    if (p.type === type) return p;
  }
  throw new Error(`No provider for database type: ${type}`);
}
