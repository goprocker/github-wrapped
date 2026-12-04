const USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

export function normalizeUsername(input: string): string {
  return input.trim().replace(/^@/, "");
}

export function isValidUsername(input: string): boolean {
  return USERNAME.test(normalizeUsername(input));
}
