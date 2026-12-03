export interface ApiErrorViewItem {
  field?: string;
  message: string;
  raw: string;
}

export interface ApiErrorViewSection {
  type: string;
  items: ApiErrorViewItem[];
}

export interface ApiErrorView {
  title?: string;
  message: string;
  sections: ApiErrorViewSection[];
  status?: number;
}

const DEFAULT_MESSAGE = 'Erro ao processar a requisicao.';

const toCleanString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && !Number.isNaN(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? undefined : parsed;
  }
  return undefined;
};

const pickFirstString = (...values: unknown[]): string | undefined => {
  for (const value of values) {
    const cleaned = toCleanString(value);
    if (cleaned) return cleaned;
  }
  return undefined;
};

const normalizeSectionLabel = (value: string): string => {
  const label = value.replace(/_/g, ' ').trim();
  return label || 'Detalhes';
};

const parseItem = (value: unknown): ApiErrorViewItem | null => {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const colonIndex = raw.indexOf(':');
  if (colonIndex > 0) {
    const field = raw.slice(0, colonIndex).trim();
    const message = raw.slice(colonIndex + 1).trim();
    if (field && message) {
      return {field, message, raw};
    }
  }
  return {message: raw, raw};
};

const normalizeItems = (value: unknown): ApiErrorViewItem[] => {
  if (Array.isArray(value)) {
    return value
      .map(item => parseItem(item))
      .filter((item): item is ApiErrorViewItem => !!item);
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    const item = parseItem(value);
    return item ? [item] : [];
  }

  if (value && typeof value === 'object') {
    const item = parseItem(JSON.stringify(value));
    return item ? [item] : [];
  }

  return [];
};

const normalizeSections = (details: unknown): ApiErrorViewSection[] => {
  if (!details) return [];

  if (Array.isArray(details)) {
    const items = normalizeItems(details);
    return items.length ? [{type: 'Detalhes', items}] : [];
  }

  if (typeof details === 'string') {
    const item = parseItem(details);
    return item ? [{type: 'Detalhes', items: [item]}] : [];
  }

  if (typeof details === 'object') {
    const sections: ApiErrorViewSection[] = [];
    Object.entries(details as Record<string, unknown>).forEach(([key, value]) => {
      const items = normalizeItems(value);
      if (items.length) {
        sections.push({type: normalizeSectionLabel(key), items});
      }
    });
    return sections;
  }

  const fallbackItem = parseItem(details);
  return fallbackItem ? [{type: 'Detalhes', items: [fallbackItem]}] : [];
};

export const isApiErrorView = (value: unknown): value is ApiErrorView => {
  if (!value || typeof value !== 'object') return false;
  const maybe = value as ApiErrorView;
  return typeof maybe.message === 'string' && Array.isArray(maybe.sections);
};

export const normalizeApiError = (input: unknown, fallbackMessage = DEFAULT_MESSAGE): ApiErrorView => {
  if (isApiErrorView(input)) return input;

  if (typeof input === 'string') {
    return {message: input, sections: []};
  }

  if (!input) {
    return {message: fallbackMessage, sections: []};
  }

  const err: any = input;
  const body = err?.error ?? err ?? {};

  if (typeof body === 'string') {
    const message = body.trim() || fallbackMessage;
    const status = toNumber(err?.status);
    return {message, sections: [], status};
  }
  const title = pickFirstString(body?.name, body?.title, body?.error, err?.name);
  const message = pickFirstString(body?.message, body?.detail, err?.message) ?? fallbackMessage;
  const status = toNumber(body?.status ?? err?.status);
  const details = body?.details ?? body?.errors;

  return {
    title,
    message,
    sections: normalizeSections(details),
    status
  };
};

export const errorToText = (error: unknown): string => {
  if (!error) return '';
  if (typeof error === 'string') return error;

  const view = isApiErrorView(error) ? error : normalizeApiError(error);
  const lines: string[] = [];
  if (view.title) lines.push(view.title);
  if (view.message) lines.push(view.message);

  for (const section of view.sections) {
    lines.push(`${section.type}:`);
    for (const item of section.items) {
      const prefix = item.field ? `${item.field}: ` : '';
      lines.push(`- ${prefix}${item.message}`);
    }
  }

  return lines.join('\n');
};
