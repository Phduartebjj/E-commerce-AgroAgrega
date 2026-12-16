export const STRONG_PASSWORD_PATTERN =
  /^(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).+$/;

export const STRONG_PASSWORD_ERROR =
  'A senha deve conter letra maiúscula, letra minúscula, número e caractere especial.';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;
