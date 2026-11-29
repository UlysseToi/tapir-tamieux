// Messages du tapir — tirés au hasard. Ajoute tes propres phrases dans chaque liste !
// Tutoiement, ton complice, jamais culpabilisant.
// Toujours dire « médaille d’argent / d’or » ou « trophée d’argent / d’or », jamais « l’argent » ou « l’or » seuls
// (on croirait qu’il s’agit des points). Les onomatopées des trophées (« ARGENT ! », « EN OR ! ») font exception.

export const MESSAGES = {
  coucou: [
    'Coucou ! Tu me chatouilles ?',
    'Toujours là, toujours musclé.',
    'On s’y remet quand tu veux !',
    'Tapir tamieux, à ton service.',
    'Hé ! Un petit étirement ?',
    'Je garde la forme pour deux.',
  ],
  seanceValidee: [
    'Tapir tamieux !',
    'Et une de plus dans la besace !',
    'Le tapir valide. Le tapir approuve.',
    'Ça transpire, ça tapire !',
    'Propre. Très propre.',
    'Ton futur toi te dit merci.',
    'Hop, dans la boîte !',
    'Le corps dit merci, le tapir dit bravo.',
  ],
  routineCochee: [
    'Petit pas, grand tapir.',
    'Les muscles se réveillent !',
    'Routine en marche !',
    'Ça s’étire, ça s’inspire.',
  ],
  medailleArgent: [
    'Médaille d’argent du jour ! 🥈',
    'Journée validée, le tapir est fier.',
    'Une activité, une médaille. Simple. Efficace.',
    'La médaille d’argent du jour est dans la poche !',
  ],
  medailleOr: [
    'Médaille d’or du jour ! 🥇',
    'Double dose aujourd’hui, respect.',
    'Médaille d’or : journée en or massif !',
    'Le tapir s’incline. Journée de champion.',
  ],
  palierArgent: [
    'Trophée d’argent ! Ça tapire fort cette semaine !',
    'Le tapir applaudit des quatre pattes !',
    'Le trophée d’argent brille déjà, le trophée d’or n’est pas loin…',
  ],
  palierOr: [
    'TROPHÉE D’OR ! Semaine idéale atteinte !',
    'Semaine parfaite. Le tapir n’a plus de mots, juste des muscles.',
    'Tapir tamieux que jamais : 100 % !',
  ],
  palierMulticolore: [
    'TROPHÉE MULTICOLORE ! Tu as dépassé la semaine idéale !',
    'Au-delà de l’idéal. Le tapir est en orbite. 🌈',
    'Niveau légende débloqué. Le tapir tremble d’admiration.',
  ],
  retourApresPause: [
    'Te revoilà ! Le tapir t’a gardé ta place au chaud.',
    'La pause, ça fait partie de l’entraînement. On repart !',
    'Bon retour ! Le premier pas est le plus beau.',
  ],
  semaineTournee: [
    'Semaine de tournée : on vise malin, pas énorme.',
    'En tournée, chaque routine compte double dans le cœur du tapir.',
    'Loges, hôtels, parkings : tout est une salle de sport.',
  ],
  semaineMixte: [
    'Semaine mixte : un pied sur le tatami, un pied sur scène !',
    'Moitié maison, moitié tournée, 100 % tapir.',
    'Entre deux valises, on garde le rythme.',
  ],
  semaineMaison: [
    'Semaine à la maison : le tatami t’attend !',
    'Retour au bercail, retour au tapis.',
  ],
  videAujourdhui: [
    'Rien encore aujourd’hui. Le tapir s’échauffe en t’attendant.',
    'Page blanche ! Une petite routine pour l’inaugurer ?',
    'Le tapir est prêt quand tu l’es. Zéro pression.',
    'Journée calme pour l’instant. Le tapir fait la sieste d’un œil.',
  ],
  videSemaine: [
    'Semaine toute neuve, tout est possible !',
    'Le tapir a rangé le tapis, prêt à le dérouler.',
    'Rien de noté cette semaine… le tapir garde la pose en attendant.',
  ],
  videHistorique: [
    'Pas encore d’historique. Ta légende commence aujourd’hui !',
    'Ici s’écriront tes exploits. Pas de pression, hein.',
  ],
  bilanBon: [
    'Belle semaine ! Le tapir est fier de toi.',
    'Semaine au top, on garde ce rythme ?',
  ],
  bilanDoux: [
    'Semaine tranquille, ça arrive. Celle-ci est toute neuve !',
    'Le repos aussi, ça muscle. Nouvelle semaine, nouvelle chance !',
  ],
};

export function pick(kind) {
  const list = MESSAGES[kind] || MESSAGES.seanceValidee;
  return list[Math.floor(Math.random() * list.length)];
}
