// Site style: no em dashes anywhere, including text pulled from official records.
// An em dash between words becomes a comma; the rest of the wording is untouched.
export const noEmDash = (_key, value) => (typeof value === 'string' ? value.replace(/\s*—\s*/g, ', ') : value);
