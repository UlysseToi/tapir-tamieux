// Poses du tapir. Pour ajouter une pose : déposer un PNG fond transparent dans assets/tapir/
// avec le nom ci-dessous. Si le fichier n'existe pas, l'appli utilise automatiquement tapir-flex.png.

export const DEFAULT_POSE = 'assets/tapir/tapir-flex.png';

export const POSES = {
  flex: 'assets/tapir/tapir-flex.png',
  course: 'assets/tapir/tapir-course.png',
  natation: 'assets/tapir/tapir-natation.png',
  jjt: 'assets/tapir/tapir-jjt.png',
  dodo: 'assets/tapir/tapir-dodo.png',
  trophee: 'assets/tapir/tapir-trophee.png',
};

/** Balise <img> d'une pose, avec repli automatique sur la pose flex. */
export function tapirImg(pose = 'flex', { cls = '', alt = '' } = {}) {
  const src = POSES[pose] || DEFAULT_POSE;
  const fallback = src === DEFAULT_POSE ? '' : ` onerror="this.onerror=null;this.src='${DEFAULT_POSE}'"`;
  return `<img class="${cls}" src="${src}" alt="${alt}"${fallback}>`;
}
