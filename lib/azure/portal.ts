const AZURE_PORTAL_HOME = 'https://portal.azure.com/';

export function buildAzurePortalResourceUrl(resourceId: string): string {
  const trimmed = resourceId.trim();
  if (!trimmed) {
    return AZURE_PORTAL_HOME;
  }

  const normalizedResourceId = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `https://portal.azure.com/#resource${normalizedResourceId}/overview`;
}
