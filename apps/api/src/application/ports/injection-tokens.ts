/**
 * DI tokens for domain ports. TS interfaces erase at runtime, so NestJS
 * needs a concrete token to bind interface -> adapter. Infrastructure
 * modules provide these; application use cases only ever @Inject them.
 */
export const TENANT_REPOSITORY_PORT = Symbol('TENANT_REPOSITORY_PORT');
export const CONVERSATION_REPOSITORY_PORT = Symbol('CONVERSATION_REPOSITORY_PORT');
export const MESSAGE_REPOSITORY_PORT = Symbol('MESSAGE_REPOSITORY_PORT');
export const INBOUND_MESSAGE_QUEUE_PORT = Symbol('INBOUND_MESSAGE_QUEUE_PORT');
export const AI_TOOL_EXECUTION_LOG_REPOSITORY_PORT = Symbol('AI_TOOL_EXECUTION_LOG_REPOSITORY_PORT');
export const ORDER_REPOSITORY_PORT = Symbol('ORDER_REPOSITORY_PORT');
export const HANDOFF_NOTIFIER_PORT = Symbol('HANDOFF_NOTIFIER_PORT');
export const CONVERSATION_HANDOFF_REPOSITORY_PORT = Symbol('CONVERSATION_HANDOFF_REPOSITORY_PORT');
export const CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT = Symbol('CONVERSATION_ASSIGNMENT_EVENT_REPOSITORY_PORT');
export const CONVERSATION_SUMMARY_REPOSITORY_PORT = Symbol('CONVERSATION_SUMMARY_REPOSITORY_PORT');
export const BOT_TEST_EXCHANGE_REPOSITORY_PORT = Symbol('BOT_TEST_EXCHANGE_REPOSITORY_PORT');
export const SUMMARY_QUEUE_PORT = Symbol('SUMMARY_QUEUE_PORT');
export const TAGGING_QUEUE_PORT = Symbol('TAGGING_QUEUE_PORT');

/** Multi-providers: one entry per registered channel adapter / tool handler. */
export const CHANNEL_ADAPTERS = Symbol('CHANNEL_ADAPTERS');
export const AI_TOOL_HANDLERS = Symbol('AI_TOOL_HANDLERS');

/** Per-tenant tools (external workflows) and the repository they are configured in. */
export const TENANT_TOOL_SOURCE_PORT = Symbol('TENANT_TOOL_SOURCE_PORT');
export const WORKFLOW_TOOL_CONFIG_REPOSITORY_PORT = Symbol('WORKFLOW_TOOL_CONFIG_REPOSITORY_PORT');

/** Admin portal: users and authentication. */
export const USER_REPOSITORY_PORT = Symbol('USER_REPOSITORY_PORT');
export const PASSWORD_HASHER_PORT = Symbol('PASSWORD_HASHER_PORT');
export const CREDENTIAL_GENERATOR_PORT = Symbol('CREDENTIAL_GENERATOR_PORT');

/** Admin portal: read side. */
export const PORTAL_CONVERSATION_QUERY_PORT = Symbol('PORTAL_CONVERSATION_QUERY_PORT');
export const PORTAL_METRICS_QUERY_PORT = Symbol('PORTAL_METRICS_QUERY_PORT');

/** Admin portal: channel credentials. PUBLIC_API_BASE_URL is the string webhooks are reached at. */
export const CHANNEL_CONFIG_REPOSITORY_PORT = Symbol('CHANNEL_CONFIG_REPOSITORY_PORT');
export const CHANNEL_CONNECTION_TESTER_PORT = Symbol('CHANNEL_CONNECTION_TESTER_PORT');
export const WHATSAPP_TEMPLATE_PORT = Symbol('WHATSAPP_TEMPLATE_PORT');
export const BUSINESS_HOURS_REPOSITORY_PORT = Symbol('BUSINESS_HOURS_REPOSITORY_PORT');
export const AUTO_ASSIGNMENT_QUERY_PORT = Symbol('AUTO_ASSIGNMENT_QUERY_PORT');
export const CONVERSATION_TAG_REPOSITORY_PORT = Symbol('CONVERSATION_TAG_REPOSITORY_PORT');
export const PIPELINE_REPOSITORY_PORT = Symbol('PIPELINE_REPOSITORY_PORT');
export const PUBLIC_API_BASE_URL = Symbol('PUBLIC_API_BASE_URL');

/** Admin portal: companies. */
export const TENANT_ADMIN_REPOSITORY_PORT = Symbol('TENANT_ADMIN_REPOSITORY_PORT');
export const WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT = Symbol('WORKFLOW_TOOL_ADMIN_REPOSITORY_PORT');
export const QUICK_REPLY_REPOSITORY_PORT = Symbol('QUICK_REPLY_REPOSITORY_PORT');

/** Admin portal: plans and manual subscriptions. SUBSCRIPTION_GRACE_DAYS is a number. */
export const PLAN_REPOSITORY_PORT = Symbol('PLAN_REPOSITORY_PORT');
export const SUBSCRIPTION_REPOSITORY_PORT = Symbol('SUBSCRIPTION_REPOSITORY_PORT');
export const SUBSCRIPTION_GRACE_DAYS = Symbol('SUBSCRIPTION_GRACE_DAYS');

/** Optional `Clock` override (tests); use cases fall back to the system clock. */
export const CLOCK = Symbol('CLOCK');

/** Per-tenant AI engine: the tenant's own provider, or the platform engine from the environment. */
export const TENANT_AI_CONFIG_REPOSITORY_PORT = Symbol('TENANT_AI_CONFIG_REPOSITORY_PORT');
export const AI_ENGINE_FACTORY_PORT = Symbol('AI_ENGINE_FACTORY_PORT');
export const PLATFORM_AI_ENGINE = Symbol('PLATFORM_AI_ENGINE');
export const AI_BASE_URL_POLICY_PORT = Symbol('AI_BASE_URL_POLICY_PORT');
/** Model of the platform engine, shown in the portal for tenants without their own engine. */
export const PLATFORM_AI_MODEL = Symbol('PLATFORM_AI_MODEL');
