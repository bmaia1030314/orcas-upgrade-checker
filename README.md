# 🐳 Orcas Upgrade Checker

**Azure Database Upgrade Readiness Checker** — validate PostgreSQL and MySQL Flexible Server major version upgrades before you commit.

> Runs 100% locally. Uses your existing Azure CLI credentials. No data leaves your machine.

## Quick Start

```bash
# 1. Install Azure CLI (if you haven't already)
#    https://aka.ms/install-azure-cli

# 2. Login to Azure
az login

# 3. Run the checker
npx orcas-upgrade-checker
```

Open **http://localhost:3000** in your browser.

## What It Does

| Feature | PostgreSQL | MySQL |
|---|---|---|
| **Readiness Checks** — server config, extensions, deprecated features | ✅ | ✅ |
| **Target Version Selection** — shows valid upgrade paths | ✅ | ✅ |
| **Upgrade Runbooks** — step-by-step checklists | ✅ | ✅ |
| **Dry-Run Upgrade** — PITR restore → upgrade clone → report (no impact on production) | ✅ | — |
| **Upgrade Log Viewer** — download, extract, and browse upgrade logs | ✅ | — |
| **AI Log Analysis** — send logs to Azure OpenAI for automated root-cause analysis | ✅ | — |
| **MySQL Shell Report** — parse `checkForServerUpgrade()` JSON output | — | ✅ |
| **Azure Portal Links** — one-click navigation to your resources | ✅ | ✅ |

## Prerequisites

| Requirement | Version | Install |
|---|---|---|
| **Node.js** | 18+ | [nodejs.org](https://nodejs.org) |
| **Azure CLI** | 2.50+ | [aka.ms/install-azure-cli](https://aka.ms/install-azure-cli) |

### Required Azure Permissions

The tool uses **read-only** operations for most features. You need:

| Permission | Used For |
|---|---|
| `Microsoft.DBforPostgreSQL/flexibleServers/read` | List and inspect PostgreSQL servers |
| `Microsoft.DBforMySQL/flexibleServers/read` | List and inspect MySQL servers |
| `Microsoft.Resources/subscriptions/read` | List subscriptions |

For **Dry-Run Upgrades** (PostgreSQL only), additional write permissions are needed:

| Permission | Used For |
|---|---|
| `Microsoft.DBforPostgreSQL/flexibleServers/write` | Create restore clone |
| `Microsoft.DBforPostgreSQL/flexibleServers/delete` | Clean up clone after test |

> **Tip**: The built-in `Reader` role is sufficient for readiness checks. For dry-run, use `Contributor` scoped to the resource group.

## Options

```bash
npx orcas-upgrade-checker [options]

Options:
  --port, -p <number>   Port to listen on (default: 3000)
  --help, -h            Show help

Environment Variables:
  PORT                  Same as --port
```

## How It Works

```
┌─────────────────────────────────────────────┐
│              Your Browser                    │
│         http://localhost:3000                 │
└──────────────┬──────────────────────────────┘
               │
┌──────────────▼──────────────────────────────┐
│         Orcas Upgrade Checker                │
│         (Next.js, runs locally)              │
│                                              │
│  ┌────────────┐  ┌────────────────────────┐  │
│  │ Readiness  │  │ Dry-Run Workflow       │  │
│  │ Checks     │  │ (restore→upgrade→     │  │
│  │            │  │  report→cleanup)       │  │
│  └─────┬──────┘  └──────┬─────────────────┘  │
│        │                │                    │
│  ┌─────▼────────────────▼─────────────────┐  │
│  │   Azure CLI Credentials (az login)     │  │
│  └─────┬──────────────────────────────────┘  │
└────────┼─────────────────────────────────────┘
         │
┌────────▼─────────────────────────────────────┐
│           Azure Resource Manager              │
│   PostgreSQL / MySQL Flexible Servers         │
└───────────────────────────────────────────────┘
```

## Privacy & Security

- **Runs entirely on your machine** — no cloud service, no SaaS, no telemetry
- **Uses your existing Azure CLI session** — no credentials stored or transmitted
- **Read-only by default** — write operations only for opt-in dry-run
- **Open source** — inspect the code yourself

## Troubleshooting

### "Not logged into Azure CLI"
```bash
az login
# If you have multiple tenants:
az login --tenant <tenant-id>
```

### "Wrong subscription"
```bash
az account set --subscription "<subscription-name-or-id>"
```

### Port already in use
```bash
npx orcas-upgrade-checker --port 8080
```

### MySQL upgrade report shows 0 errors/warnings
Make sure you save the MySQL Shell output as **JSON format**:
```bash
mysqlsh admin@yourserver.mysql.database.azure.com
util.checkForServerUpgrade('admin@yourserver.mysql.database.azure.com', {"targetVersion":"8.0.44","outputFormat":"JSON"})
```

## Development

```bash
git clone <repo-url>
cd orcas_upgrade_checker
npm install
npm run dev          # Dev server with hot reload
npm run test         # Run tests
npm run lint         # Lint
npm run build        # Production build
```

## License

MIT — see [LICENSE](LICENSE)
