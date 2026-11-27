/** Associated data binding an endpoint secret to its row (see SecretBox). */
export const endpointSecretAad = (tenantId: string, endpointId: string): string =>
  `webhook:${tenantId}:${endpointId}`;
