/**
 * Situação "ativo" de um animal tem duas grafias na base:
 * - "Ativo": seed e cadastro manual (app/animais/novo);
 * - "active": importação (lib/importacao, migration 179) e a 1ª carga real da FSJBE.
 *
 * Filtro de animal ativo usa SEMPRE `.in("status", STATUS_ANIMAL_ATIVO)` —
 * `.eq("status", "Ativo")` esconde os animais importados (a tela de pesagem
 * ficava vazia para a FSJBE).
 */
export const STATUS_ANIMAL_ATIVO: string[] = ["Ativo", "active"];
