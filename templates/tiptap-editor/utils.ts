import type {CSSProperties} from 'react';

export function cx(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ');
}

export function makeRecipe(baseClassName: string) {
  return (variants?: Record<string, unknown>) => {
    const classes = [baseClassName];
    if (variants) {
      for (const [key, value] of Object.entries(variants)) {
        if (value === undefined || value === null || value === false) continue;
        classes.push(`${baseClassName}--${key}-${String(value)}`);
      }
    }
    return cx(...classes);
  };
}

export function mergeStyles(...styles: Array<CSSProperties | undefined | null | false>) {
  return Object.assign({}, ...styles.filter(Boolean)) as CSSProperties;
}
