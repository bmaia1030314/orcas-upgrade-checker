import { getAccessToken } from '@/lib/auth/session';
import { fetchAzureArm, throwForAzureArmResponse } from '@/lib/azure/arm-request';
import type {
  ServerConfiguration,
  ServerParameter,
  FirewallRule,
  HighAvailabilityConfig,
} from '@/types/azure';

const ARM_BASE = 'https://management.azure.com';
const API_VERSION_PG = '2022-12-01';
const API_VERSION_MYSQL = '2023-12-30';

function getApiVersion(resourceId: string): string {
  return resourceId.toLowerCase().includes('microsoft.dbformysql') ? API_VERSION_MYSQL : API_VERSION_PG;
}

/**
 * Service for fetching PostgreSQL Flexible Server configuration via ARM REST API.
 * Uses DefaultAzureCredential via getAccessToken() for authentication.
 */
export class AzureServerConfigService {
  private async armGet<T>(url: string): Promise<T> {
    const token = await getAccessToken();
    const response = await fetchAzureArm(url, {
      token,
      operation: `fetching server configuration from ${url}`,
    });
    await throwForAzureArmResponse(response, 'ARM API error');

    return response.json() as Promise<T>;
  }

  async getServerConfiguration(
    resourceId: string
  ): Promise<ServerConfiguration> {
    const [parameters, firewallRules, haConfig] = await Promise.all([
      this.getParameters(resourceId),
      this.getFirewallRules(resourceId),
      this.getHAConfig(resourceId),
    ]);

    return { parameters, firewallRules, haConfig };
  }

  async getParameters(
    resourceId: string
  ): Promise<ServerParameter[]> {
    interface ArmConfigValue {
      id: string;
      name: string;
      properties: {
        value: string;
        defaultValue: string;
        source: string;
        dataType: string;
        allowedValues?: string;
        description?: string;
      };
    }

    interface ArmConfigResponse {
      value: ArmConfigValue[];
    }

    const url = `${ARM_BASE}${resourceId}/configurations?api-version=${getApiVersion(resourceId)}`;
    const data = await this.armGet<ArmConfigResponse>(url);

    return (data.value || []).map((cfg) => ({
      name: cfg.name,
      value: cfg.properties.value,
      defaultValue: cfg.properties.defaultValue,
      source: cfg.properties.source,
      dataType: cfg.properties.dataType,
      allowedValues: cfg.properties.allowedValues,
      description: cfg.properties.description,
      isReadOnly: false,
      isDynamic: false,
    }));
  }

  async getFirewallRules(
    resourceId: string
  ): Promise<FirewallRule[]> {
    interface ArmFirewallRule {
      id: string;
      name: string;
      properties: {
        startIpAddress: string;
        endIpAddress: string;
      };
    }

    interface ArmFirewallResponse {
      value: ArmFirewallRule[];
    }

    const url = `${ARM_BASE}${resourceId}/firewallRules?api-version=${getApiVersion(resourceId)}`;
    const data = await this.armGet<ArmFirewallResponse>(url);

    return (data.value || []).map((rule) => ({
      id: rule.id,
      name: rule.name,
      startIpAddress: rule.properties.startIpAddress,
      endIpAddress: rule.properties.endIpAddress,
    }));
  }

  async getHAConfig(
    resourceId: string
  ): Promise<HighAvailabilityConfig | null> {
    interface ArmServerResponse {
      properties?: {
        highAvailability?: {
          mode: string;
          state: string;
          standbyAvailabilityZone?: string;
        };
      };
    }

    const url = `${ARM_BASE}${resourceId}?api-version=${getApiVersion(resourceId)}`;
    const data = await this.armGet<ArmServerResponse>(url);
    const ha = data.properties?.highAvailability;

    if (!ha) return null;

    return {
      mode: ha.mode,
      state: ha.state,
      standbyAvailabilityZone: ha.standbyAvailabilityZone,
    };
  }
}
