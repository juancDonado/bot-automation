/** Cache keys shared by more than one screen. Keys of company data always include the tenantId. */
export const TENANTS_KEY = ['tenants'] as const;

/** A company's AI engine (Configuración del bot and the admin's Dashboard warning). */
export const aiEngineKey = (tenantId: string) => ['ai-engine', tenantId] as const;
