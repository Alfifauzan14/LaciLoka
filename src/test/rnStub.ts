export const Platform = {
  OS: 'web' as const,
  select: <T>(spec: { web?: T; android?: T; default?: T }): T | undefined =>
    spec.web ?? spec.default,
};
