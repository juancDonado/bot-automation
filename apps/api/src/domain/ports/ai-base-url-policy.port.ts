/** Whether a tenant may point its AI engine at a base URL (public https only, outside development). */
export interface AiBaseUrlPolicyPort {
  isAllowed(baseUrl: string): Promise<boolean>;
}
