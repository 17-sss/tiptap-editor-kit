import {createContext, createElement, useContext, useMemo, type ReactNode} from 'react';

import labelsJson from './labels.json';
import type {TiptapEditorLabelOverrides, TiptapEditorLabels, TiptapEditorLocale} from './types';

export const DEFAULT_TIPTAP_LOCALE: TiptapEditorLocale = 'ko';

export const DEFAULT_TIPTAP_LABELS = labelsJson as Record<TiptapEditorLocale, TiptapEditorLabels>;

type AnyRecord = Record<string, unknown>;

interface TiptapTranslationContextValue {
  locale?: TiptapEditorLocale;
  labels?: TiptapEditorLabelOverrides;
}

const TiptapTranslationContext = createContext<TiptapTranslationContextValue>({});

function deepMerge<T extends AnyRecord>(base: T, override?: TiptapEditorLabelOverrides): T {
  if (!override) return base;
  const result: AnyRecord = {...base};
  for (const [key, value] of Object.entries(override)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && typeof result[key] === 'object') {
      result[key] = deepMerge(result[key] as AnyRecord, value as TiptapEditorLabelOverrides);
    } else if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as T;
}

function resolvePath(source: AnyRecord, key: string) {
  return key.split('.').reduce<unknown>((current, part) => {
    if (!current || typeof current !== 'object') return undefined;
    return (current as AnyRecord)[part];
  }, source);
}

function interpolate(template: string, params?: Record<string, string | number>) {
  if (!params) return template;
  return template.replace(/{{\s*(\w+)\s*}}/g, (_, key) => String(params[key] ?? ''));
}

function resolveTiptapLocale(locale?: TiptapEditorLocale): TiptapEditorLocale {
  return locale && DEFAULT_TIPTAP_LABELS[locale] ? locale : DEFAULT_TIPTAP_LOCALE;
}

export function useTiptapTranslation(
  locale?: TiptapEditorLocale,
  labelOverrides?: TiptapEditorLabelOverrides,
) {
  const context = useContext(TiptapTranslationContext);
  const resolvedLocale = locale ?? context.locale;
  const resolvedLabelOverrides = labelOverrides ?? context.labels;
  const labels = useMemo(() => {
    const baseLabels = DEFAULT_TIPTAP_LABELS[resolveTiptapLocale(resolvedLocale)];

    return deepMerge(baseLabels as unknown as AnyRecord, resolvedLabelOverrides) as unknown as TiptapEditorLabels;
  }, [resolvedLabelOverrides, resolvedLocale]);

  return {
    labels,
    t(key: string, params?: Record<string, string | number>) {
      const value = resolvePath(labels as unknown as AnyRecord, key);
      return interpolate(typeof value === 'string' ? value : key, params);
    },
  };
}

interface TiptapTranslationProviderProps {
  locale?: TiptapEditorLocale;
  labels?: TiptapEditorLabelOverrides;
  children: ReactNode;
}

export function TiptapTranslationProvider({
  locale,
  labels,
  children,
}: TiptapTranslationProviderProps) {
  const value = useMemo(() => ({locale, labels}), [labels, locale]);

  return createElement(TiptapTranslationContext.Provider, {value}, children);
}
