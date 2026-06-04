/**
 * Read Replicas — list read replicas for Azure flexible servers.
 */

import {
  PostgreSQLManagementFlexibleServerClient,
  type Server as PostgreSqlServer,
} from '@azure/arm-postgresql-flexible';
import {
  MySQLManagementFlexibleServerClient,
  type Server as MySqlServer,
} from '@azure/arm-mysql-flexible';
import { getCredential } from '@/lib/auth/session';
import { parseResourceId } from './utils';
import type { ReadReplica, CreateReplicaParams } from '@/types/azure';

// --- Singleton client caches ---

const pgClients = new Map<string, PostgreSQLManagementFlexibleServerClient>();
const mysqlClients = new Map<string, MySQLManagementFlexibleServerClient>();

function getPgClient(subscriptionId: string): PostgreSQLManagementFlexibleServerClient {
  if (!pgClients.has(subscriptionId)) {
    pgClients.set(subscriptionId, new PostgreSQLManagementFlexibleServerClient(getCredential(), subscriptionId));
  }
  return pgClients.get(subscriptionId)!;
}

function getMySqlClient(subscriptionId: string): MySQLManagementFlexibleServerClient {
  if (!mysqlClients.has(subscriptionId)) {
    mysqlClients.set(subscriptionId, new MySQLManagementFlexibleServerClient(getCredential(), subscriptionId));
  }
  return mysqlClients.get(subscriptionId)!;
}

// --- Replica operations ---

export async function listReplicas(resourceId: string): Promise<ReadReplica[]> {
  const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);
  const replicas: ReadReplica[] = [];

  if (databaseType === 'postgresql') {
    const client = getPgClient(subscriptionId);
    for await (const replica of client.replicas.listByServer(resourceGroup, serverName)) {
      replicas.push({
        id: replica.id ?? '',
        name: replica.name ?? '',
        location: replica.location ?? '',
        state: replica.state ?? '',
        replicationRole: replica.replicationRole ?? '',
        sourceServerId: replica.sourceServerResourceId ?? '',
      });
    }
  } else {
    const client = getMySqlClient(subscriptionId);
    for await (const replica of client.replicas.listByServer(resourceGroup, serverName)) {
      replicas.push({
        id: replica.id ?? '',
        name: replica.name ?? '',
        location: replica.location ?? '',
        state: replica.state ?? '',
        replicationRole: replica.replicationRole ?? '',
        sourceServerId: replica.sourceServerResourceId ?? '',
      });
    }
  }

  return replicas;
}

export async function createReplica(
  resourceId: string,
  params: CreateReplicaParams
): Promise<ReadReplica> {
  const { subscriptionId, resourceGroup, serverName, databaseType } = parseResourceId(resourceId);

  if (databaseType === 'postgresql') {
    const client = getPgClient(subscriptionId);
    const sourceServer = await client.servers.get(resourceGroup, serverName);
    const payload: PostgreSqlServer = {
      location: params.location || sourceServer.location || '',
      sourceServerResourceId: resourceId,
      createMode: 'Replica',
    };

    if (params.sku) {
      payload.sku = { name: params.sku.name, tier: params.sku.tier };
    }
    if (params.storageSizeGB || params.storageAutoGrow) {
      payload.storage = {
        ...(params.storageSizeGB && { storageSizeGB: params.storageSizeGB }),
        ...(params.storageAutoGrow && { autoGrow: params.storageAutoGrow }),
      };
    }
    if (params.availabilityZone) {
      payload.availabilityZone = params.availabilityZone;
    }
    if (params.backupRetentionDays !== undefined || params.geoRedundantBackup) {
      payload.backup = {
        ...(params.backupRetentionDays !== undefined && { backupRetentionDays: params.backupRetentionDays }),
        ...(params.geoRedundantBackup && { geoRedundantBackup: params.geoRedundantBackup }),
      };
    }
    if (params.highAvailabilityMode) {
      payload.highAvailability = { mode: params.highAvailabilityMode };
    }
    if (params.tags) {
      payload.tags = params.tags;
    }

    const poller = await client.servers.beginCreateOrUpdate(resourceGroup, params.replicaName, payload);
    const result = await poller.pollUntilDone();
    return {
      id: result.id ?? '',
      name: result.name ?? '',
      location: result.location ?? '',
      state: result.state ?? '',
      replicationRole: result.replicationRole ?? '',
      sourceServerId: result.sourceServerResourceId ?? '',
    };
  } else {
    const client = getMySqlClient(subscriptionId);
    const sourceServer = await client.servers.get(resourceGroup, serverName);
    const payload: MySqlServer = {
      location: params.location || sourceServer.location || '',
      sourceServerResourceId: resourceId,
      createMode: 'Replica',
    };

    if (params.sku) {
      payload.sku = { name: params.sku.name, tier: params.sku.tier };
    }
    if (params.storageSizeGB || params.storageAutoGrow) {
      payload.storage = {
        ...(params.storageSizeGB && { storageSizeGB: params.storageSizeGB }),
        ...(params.storageAutoGrow && { autoGrow: params.storageAutoGrow }),
      };
    }
    if (params.availabilityZone) {
      payload.availabilityZone = params.availabilityZone;
    }
    if (params.backupRetentionDays !== undefined || params.geoRedundantBackup) {
      payload.backup = {
        ...(params.backupRetentionDays !== undefined && { backupRetentionDays: params.backupRetentionDays }),
        ...(params.geoRedundantBackup && { geoRedundantBackup: params.geoRedundantBackup }),
      };
    }
    if (params.highAvailabilityMode) {
      payload.highAvailability = { mode: params.highAvailabilityMode };
    }
    if (params.tags) {
      payload.tags = params.tags;
    }

    const poller = await client.servers.beginCreate(resourceGroup, params.replicaName, payload);
    const result = await poller.pollUntilDone();
    return {
      id: result.id ?? '',
      name: result.name ?? '',
      location: result.location ?? '',
      state: result.state ?? '',
      replicationRole: result.replicationRole ?? '',
      sourceServerId: result.sourceServerResourceId ?? '',
    };
  }
}

