/** Tabs of Configuración del bot. */
const BOT_TABS = ['prompt', 'tools', 'engine', 'handoff'] as const;
export type BotTab = (typeof BOT_TABS)[number];
/** The open tab lives in the address (`?tab=engine`); the prompt tab is the default and is left out. */
export interface BotSearch {
  tab?: Exclude<BotTab, 'prompt'>;
}

export function isBotTab(value: unknown): value is BotTab {
  return BOT_TABS.includes(value as BotTab);
}
