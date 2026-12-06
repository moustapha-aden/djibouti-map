/** Contest « Ma ville, mon patrimoine », 50th anniversary of the Independence. */
export const CONTEST_NAME = "Ma ville, mon patrimoine";

export const CONTEST_TAGLINE = "Concours photo national · 50 ans de l'Indépendance";

export const CONTEST_BASE_PATH = "/patrimoine";

/** Participant pages: SMS login, registration form, own space. */
export const CONTEST_LOGIN_PATH = "/patrimoine/connexion";
export const CONTEST_REGISTRATION_PATH = "/patrimoine/inscription";
export const CONTEST_SPACE_PATH = "/patrimoine/espace";

/** Organisers and technical partner, as given in the contest brief. */
export const CONTEST_ORGANIZERS = "le MENFOP et le ministère de la Jeunesse";

export const CONTEST_TECHNICAL_PARTNER = "Hypercube";


/** Heritage categories of the photos (plan, question Q7: default list). */
export const CONTEST_CATEGORIES = [
  { id: "monuments", label: "Monuments", description: "Bâtiments, statues, édifices qui ont marqué l'histoire du quartier." },
  { id: "places", label: "Lieux de vie", description: "Marchés, places, cafés, cours d'école : là où le quartier se rencontre." },
  { id: "crafts", label: "Savoir-faire", description: "Artisans, gestes et métiers transmis de génération en génération." },
  { id: "festivities", label: "Fêtes", description: "Célébrations, danses et rassemblements qui rythment l'année." },
  { id: "oral-memory", label: "Mémoire orale", description: "Récits des anciens, chants, histoires attachées à un lieu." },
  { id: "place-names", label: "Noms de lieux", description: "Le nom local d'un lieu, en somali, afar, arabe ou français, et son origine." },
] as const;

export const CONTEST_STEPS = [
  { title: "S'inscrire", text: "Avec votre numéro de téléphone et un code reçu par SMS, sans mot de passe. Seul ou en équipe, avec votre établissement si vous êtes élève." },
  { title: "Réserver un secteur", text: "Choisissez sur la carte un secteur de votre ville, dans la limite des places disponibles." },
  { title: "Photographier et raconter", text: "Prenez la photo dans l'application, sur place, puis racontez l'histoire du lieu et donnez son nom local." },
  { title: "Modération et jury", text: "Chaque photo est vérifiée, puis notée par un jury qui ne connaît pas son auteur." },
] as const;
