export const POSTGRESQL_TARGET_VERSIONS = ['13', '14', '15', '16', '17', '18'] as const;

export const MYSQL_KNOWN_VERSIONS = ['5.7', '8.0.44', '8.4.7', '9.5.0'] as const;
export const MYSQL_TARGET_VERSIONS = ['8.0.44', '8.4.7', '9.5.0'] as const;

function parseVersionPart(versionPart: string | undefined): number {
  const parsed = Number.parseInt(versionPart ?? '0', 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function compareVersionValues(left: string, right: string): number {
  const leftParts = left.split('.');
  const rightParts = right.split('.');
  const maxLength = Math.max(leftParts.length, rightParts.length);

  for (let index = 0; index < maxLength; index += 1) {
    const normalizedLeft = parseVersionPart(leftParts[index]);
    const normalizedRight = parseVersionPart(rightParts[index]);

    if (normalizedLeft > normalizedRight) {
      return 1;
    }
    if (normalizedLeft < normalizedRight) {
      return -1;
    }
  }

  return 0;
}

export function getPostgreSqlUpgradeTargets(
  currentVersion?: string,
  supportedVersions: readonly string[] = POSTGRESQL_TARGET_VERSIONS,
): string[] {
  if (!currentVersion) {
    return [...supportedVersions];
  }

  const currentMajor = Number.parseInt(currentVersion, 10);
  if (Number.isNaN(currentMajor)) {
    return [...supportedVersions];
  }

  return supportedVersions.filter((candidateVersion) => {
    const candidateMajor = Number.parseInt(candidateVersion, 10);
    if (Number.isNaN(candidateMajor)) {
      return false;
    }
    return candidateMajor > currentMajor;
  });
}

export function getMySqlUpgradeTargets(
  currentVersion?: string,
  supportedVersions: readonly string[] = MYSQL_TARGET_VERSIONS,
): string[] {
  if (!currentVersion) {
    return [...supportedVersions];
  }

  // MySQL only allows upgrading to the next major version family (no skipping).
  // e.g. 5.7 → 8.0.x only (not 8.4.x), 8.0.x → 8.4.x only
  // But within the same family, minor/patch upgrades are allowed (8.0.21 → 8.0.34)
  const currentMajor = getMySqlMajorFamily(currentVersion);

  const higherVersions = supportedVersions.filter(
    (candidate) => compareVersionValues(candidate, currentVersion) > 0,
  );

  if (!currentMajor) {
    return higherVersions;
  }

  const nextMajor = getNextMySqlMajorFamily(currentMajor);

  // Allow: same family (minor upgrades) + next major family only
  return higherVersions.filter((candidate) => {
    const candidateMajor = getMySqlMajorFamily(candidate);
    if (!candidateMajor) return false;
    return candidateMajor === currentMajor || candidateMajor === nextMajor;
  });
}

function getMySqlMajorFamily(version: string): string | null {
  const parts = version.split('.');
  if (parts.length < 2) return null;
  const major = Number.parseInt(parts[0], 10);
  const minor = Number.parseInt(parts[1], 10);
  if (Number.isNaN(major) || Number.isNaN(minor)) return null;
  // 5.7 → "5.7", 8.0.x → "8.0", 8.4.x → "8.4"
  return `${major}.${minor}`;
}

function getNextMySqlMajorFamily(currentFamily: string): string | null {
  // MySQL upgrade path: 5.7 → 8.0 → 8.4
  const upgradePath = ['5.7', '8.0', '8.4', '9.5'];
  const index = upgradePath.indexOf(currentFamily);
  if (index === -1 || index >= upgradePath.length - 1) return null;
  return upgradePath[index + 1];
}
