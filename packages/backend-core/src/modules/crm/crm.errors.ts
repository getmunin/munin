export class CrmInvalidError extends Error {
  readonly code: string;
  constructor(message: string, opts?: { code?: string }) {
    super(`crm_invalid: ${message}`);
    this.code = opts?.code ?? 'crm_invalid';
  }
}
