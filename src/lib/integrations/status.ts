export interface IntegrationSecretStatus {
  provider: string;
  label: string;
  configured: boolean;
  requiredEnvVars: string[];
  description: string;
}

export function getSecretStatusList(): IntegrationSecretStatus[] {
  const has = (name: string) => Boolean(process.env[name]?.trim());
  return [
    {
      provider: "hubspot",
      label: "HubSpot CRM",
      configured: has("HUBSPOT_ACCESS_TOKEN"),
      requiredEnvVars: ["HUBSPOT_ACCESS_TOKEN"],
      description: "Sync purchase inquiries, closed-won deals, and pipeline metrics into Scorecard.",
    },
    {
      provider: "command_center",
      label: "Command Center API",
      configured: has("COMMAND_CENTER_API_URL") && has("COMMAND_CENTER_API_KEY"),
      requiredEnvVars: ["COMMAND_CENTER_API_URL", "COMMAND_CENTER_API_KEY"],
      description: "Pull Nine-Signal, aged inventory, proposals, and gross profit from Neal's read-only endpoint.",
    },
    {
      provider: "google_sheets",
      label: "Google Sheets (EOS Tracker)",
      configured: has("GOOGLE_SERVICE_ACCOUNT_JSON"),
      requiredEnvVars: ["GOOGLE_SERVICE_ACCOUNT_JSON"],
      description: "Live read/sync from your EOS tracker spreadsheet.",
    },
    {
      provider: "slack",
      label: "Slack",
      configured: has("SLACK_BOT_TOKEN"),
      requiredEnvVars: ["SLACK_BOT_TOKEN"],
      description: "Ingest leadership channels & post L10 recaps.",
    },
    {
      provider: "granola",
      label: "Granola Call Notes",
      configured: has("GRANOLA_WEBHOOK_SECRET"),
      requiredEnvVars: ["GRANOLA_WEBHOOK_SECRET"],
      description: "Webhook forwarding (plus built-in paste/upload anytime).",
    },
    {
      provider: "email",
      label: "Gmail / Email",
      configured:
        has("GMAIL_CLIENT_ID") &&
        has("GMAIL_CLIENT_SECRET") &&
        has("GMAIL_REFRESH_TOKEN"),
      requiredEnvVars: [
        "GMAIL_CLIENT_ID",
        "GMAIL_CLIENT_SECRET",
        "GMAIL_REFRESH_TOKEN",
      ],
      description: "Pull tagged leadership emails into Signal Inbox & L10 Prep.",
    },
    {
      provider: "notion",
      label: "Notion",
      configured: has("NOTION_API_KEY"),
      requiredEnvVars: ["NOTION_API_KEY"],
      description: "Link Core Processes and V/TO docs from Notion.",
    },
    {
      provider: "jira",
      label: "Jira",
      configured:
        has("JIRA_BASE_URL") && has("JIRA_EMAIL") && has("JIRA_API_TOKEN"),
      requiredEnvVars: ["JIRA_BASE_URL", "JIRA_EMAIL", "JIRA_API_TOKEN"],
      description: "Sync engineering issues/epics into Rocks & To-Dos.",
    },
    {
      provider: "ai",
      label: "AI Engine (Anthropic / OpenAI)",
      configured: has("ANTHROPIC_API_KEY") || has("OPENAI_API_KEY"),
      requiredEnvVars: ["ANTHROPIC_API_KEY", "OPENAI_API_KEY"],
      description:
        "Powers AI L10 Prep, Signal Ingestion & EOS Coach (heuristic fallback active when unset).",
    },
  ];
}
