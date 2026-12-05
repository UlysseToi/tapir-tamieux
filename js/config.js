// Réglages techniques de l'appli.

// Identifiant client OAuth Google (type « Application Web »), à créer dans la Google Cloud Console.
// Laisser vide tant que la sauvegarde Drive n'est pas configurée : l'appli marche quand même en local.
export const GOOGLE_CLIENT_ID = '';

export const APP_VERSION = '1.9.0';

// Délai de regroupement des sauvegardes Drive après une saisie (ms).
export const BACKUP_DEBOUNCE_MS = 4000;
