export const RESTRICTED_NAME_ERROR =
  "Le nom « Franck Mby » est réservé et ne peut pas être utilisé.";

export function isRestrictedAccountName(name: string): boolean {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  return normalized === 'franckmby' || normalized.includes('franckmby');
}
