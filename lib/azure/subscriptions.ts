import { getAccessToken } from '@/lib/auth/session';
import { fetchAzureArm, throwForAzureArmResponse } from '@/lib/azure/arm-request';
import type { AzureSubscription } from '@/types/azure';

const ARM_BASE = 'https://management.azure.com';
const SUBSCRIPTIONS_TIMEOUT_MS = 30_000;

/**
 * Lists Azure subscriptions using DefaultAzureCredential via ARM REST API.
 */
export class AzureSubscriptionService {
  async listSubscriptions(): Promise<AzureSubscription[]> {
    const token = await getAccessToken();
    const subscriptions: AzureSubscription[] = [];
    let url: string | null =
      `${ARM_BASE}/subscriptions?api-version=2022-12-01`;

    while (url) {
      const response = await fetchAzureArm(url, {
        token,
        operation: 'listing Azure subscriptions',
        timeoutMs: SUBSCRIPTIONS_TIMEOUT_MS,
      });
      await throwForAzureArmResponse(response, 'Failed to list subscriptions');

      const data = (await response.json()) as {
        value: {
          subscriptionId: string;
          displayName: string;
          state: string;
          tenantId: string;
        }[];
        nextLink?: string;
      };

      for (const sub of data.value) {
        subscriptions.push({
          subscriptionId: sub.subscriptionId,
          displayName: sub.displayName,
          state: sub.state,
          tenantId: sub.tenantId,
        });
      }

      url = data.nextLink ?? null;
    }

    return subscriptions;
  }
}
