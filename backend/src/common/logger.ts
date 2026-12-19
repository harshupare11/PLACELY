import type { LogLevel } from '../config/env.js';

export type LogContext = Record<string, unknown>;

export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  child(defaultContext: LogContext): Logger;
}

const LOG_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

function serializeError(value: unknown): unknown {
  if (!(value instanceof Error)) {
    return value;
  }
  return {
    name: value.name,
    message: value.message,
    stack: value.stack,
  };
}

function normalizeContext(context?: LogContext): LogContext | undefined {
  if (!context) return undefined;
  const entries = Object.entries(context).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return undefined;

  const normalized: LogContext = {};
  for (const [key, value] of entries) {
    normalized[key] = value instanceof Error ? serializeError(value) : value;
  }
  return normalized;
}

export interface CreateLoggerOptions {
  level: LogLevel;
  json?: boolean;
  defaultContext?: LogContext;
  sink?: {
    log: (line: string) => void;
    error: (line: string) => void;
  };
}

/**
 * Creates a structured application logger with level filtering and contextual metadata.
 */
export function createLogger(options: CreateLoggerOptions): Logger {
  const minPriority = LOG_PRIORITY[options.level];
  const useJson = options.json ?? false;
  const baseContext = options.defaultContext ?? {};
  const sink = options.sink ?? console;

  const write = (level: Exclude<LogLevel, 'silent'>, message: string, context?: LogContext) => {
    if (LOG_PRIORITY[level] < minPriority) {
      return;
    }

    const timestamp = new Date().toISOString();
    const mergedContext = normalizeContext({ ...baseContext, ...context });

    let line: string;
    if (useJson) {
      line = JSON.stringify({
        timestamp,
        level,
        message,
        ...(mergedContext ? { context: mergedContext } : {}),
      });
    } else {
      const ctxPart = mergedContext ? ` ${JSON.stringify(mergedContext)}` : '';
      line = `[${timestamp}] ${level.toUpperCase()} ${message}${ctxPart}`;
    }

    if (level === 'error' || level === 'warn') {
      sink.error(line);
    } else {
      sink.log(line);
    }
  };

  return {
    debug: (message, context) => write('debug', message, context),
    info: (message, context) => write('info', message, context),
    warn: (message, context) => write('warn', message, context),
    error: (message, context) => write('error', message, context),
    child: (defaultContext) =>
      createLogger({
        level: options.level,
        json: useJson,
        defaultContext: { ...baseContext, ...defaultContext },
        sink,
      }),
  };
}
