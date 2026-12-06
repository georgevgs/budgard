// Stripe error messages can repeat request values such as the customer email,
// so only the fields that identify the failure are logged.
export const describeStripeError = (status: number, body: string): string => {
  const fields = readErrorFieldsOrNull(body);
  if (null === fields) {
    return `status ${status}`;
  } else {
    return [
      `status ${status}`,
      ...describeField('type', fields.type),
      ...describeField('code', fields.code),
      ...describeField('param', fields.param),
    ].join(' ');
  }
};

// --- Helpers ---

type StripeErrorFields = {
  type: string | undefined;
  code: string | undefined;
  param: string | undefined;
};

const describeField = (name: string, value: string | undefined): string[] => {
  if (undefined === value) {
    return [];
  } else {
    return [`${name}=${value}`];
  }
};

const readErrorFieldsOrNull = (body: string): StripeErrorFields | null => {
  try {
    const parsed: unknown = JSON.parse(body);
    if (isErrorEnvelope(parsed)) {
      return {
        type: readStringOrUndefined(parsed.error.type),
        code: readStringOrUndefined(parsed.error.code),
        param: readStringOrUndefined(parsed.error.param),
      };
    } else {
      return null;
    }
  } catch {
    return null;
  }
};

const isErrorEnvelope = (
  value: unknown,
): value is { error: Record<string, unknown> } => {
  return (
    'object' === typeof value &&
    null !== value &&
    'error' in value &&
    'object' === typeof value.error &&
    null !== value.error
  );
};

const readStringOrUndefined = (value: unknown): string | undefined => {
  if ('string' === typeof value) {
    return value;
  } else {
    return undefined;
  }
};
