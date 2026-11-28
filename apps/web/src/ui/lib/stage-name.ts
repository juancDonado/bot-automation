import type { TFunction } from 'i18next';
import type { StagePreset } from '@/domain/pipeline';

/** The name the company gave a stage, or the translated name of its default. */
export function stageName(stage: { readonly name: string | null; readonly preset: StagePreset | null }, t: TFunction) {
  if (stage.name) return stage.name;
  return stage.preset ? t(`pipeline.presets.${stage.preset}`) : t('pipeline.unnamed');
}
