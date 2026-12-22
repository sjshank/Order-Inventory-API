export const isUniqueViolation = (err: unknown): boolean => {
  if (typeof err !== 'object' || err === null) return false;
  const cause = 'cause' in err ? err.cause : undefined;
  const code = (c: unknown) =>
    typeof c === 'object' && c !== null && 'code' in c && c.code === '23505';
  return code(err) || code(cause);
};
