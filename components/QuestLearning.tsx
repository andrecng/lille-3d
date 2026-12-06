import { Compass } from "lucide-react";

type Learning = { skills: string[]; activity: string };

const learningByQuestId: Record<string, Learning> = {
  "diagngrow-grandplace-patrimoine-immateriel": {
    skills: ["Scorer la maturité PI", "Croiser les 4 méthodes OCDE", "Arbitrer capital & levée de fonds"],
    activity: "Auditer logiciel, brevet et données d'une startup lilloise avec Diag n'Grow, comparer les méthodes coûts/marché/redevances/surprofits et trancher la stratégie d'apport au capital.",
  },
  "diagngrow-competences-invisibles": {
    skills: ["Se connaître", "Valoriser ses compétences", "S'orienter"],
    activity: "Faire l'inventaire de ce que la classe sait faire hors des notes, puis s'en servir pour choisir stages et orientation.",
  },
  "diagngrow-savoir-faire-wazemmes": {
    skills: ["Interroger", "Évaluer l'immatériel", "Argumenter"],
    activity: "Interviewer trois artisans, repérer ce qui fait la valeur de leur activité et proposer comment la protéger.",
  },
  "diagngrow-invention-robotique": {
    skills: ["Évaluer une invention", "Comparer des options", "Décider en équipe"],
    activity: "Estimer le capteur du club, peser brevet, licence libre ou cession, puis trancher au Conseil.",
  },
  "diagngrow-appli-eleves": {
    skills: ["Estimer un logiciel", "Négocier", "Défendre un projet"],
    activity: "Chiffrer l'appli des élèves et négocier avec la mairie les conditions de sa reprise.",
  },
  "deule-baignable": {
    skills: ["Vérifier des données", "Argumenter", "Concilier des besoins"],
    activity: "Comparer les relevés après la pluie, défendre un accès pour les habitants et décider quand la baignade pourra ouvrir.",
  },
  "friche-fives": {
    skills: ["Écouter les habitants", "Concevoir", "Arbitrer des usages"],
    activity: "Proposer un partage des anciennes halles entre logements, ateliers et espaces frais pour le quartier.",
  },
  "cours-ecole-vegetalisees": {
    skills: ["Observer", "Mesurer", "Co-concevoir"],
    activity: "Repérer les zones chaudes, placer de l’ombre et tester un aménagement avec les élèves qui utilisent la cour.",
  },
  "lille-theatre-parcours-sans-marche": {
    skills: ["Logistique bas-carbone", "Chiffrer un budget", "Arbitrer avec la mairie"],
    activity: "Cartographier les tournées des cantines du centre, comparer camions diesel et vélos-cargos réfrigérés et défendre un plan sans hausse du prix du repas.",
  },
  "lille-rihour-eau-gratuite": {
    skills: ["Enquêter sur le terrain", "Prototyper", "Tester"],
    activity: "Relever les points d’eau en été, puis faire tester un panneau par des passants.",
  },
  "lille-republique-seconde-vie": {
    skills: ["Inventorier", "Organiser un prêt", "Coopérer"],
    activity: "Suivre trois matériaux après le démontage d’une exposition et trouver un nouvel utilisateur pour chacun.",
  },
  "lille-saint-sauveur-sols": {
    skills: ["Mesurer", "Comparer", "Expérimenter"],
    activity: "Chronométrer l’infiltration de l’eau sur trois sols et défendre un aménagement avec les résultats.",
  },
  "serre-mars": {
    skills: ["Comparer des scénarios", "Concevoir", "Prioriser"],
    activity: "Choisir ce que la serre doit produire en premier en tenant compte de l’eau, de l’énergie et des besoins de la mission.",
  },
};

const defaultLearning: Learning = {
  skills: ["Enquêter", "Confronter des options", "Décider en équipe"],
  activity: "Recueillir des informations, comparer les options des agents et expliquer au Conseil la décision de l’équipe.",
};

export function QuestLearning({ questId, compact = false }: { questId: string; compact?: boolean }) {
  const { skills, activity } = learningByQuestId[questId] ?? defaultLearning;

  return (
    <div className={compact ? "mt-2" : "board-card-cyan rounded-2xl p-4"}>
      {compact ? <p className="text-[11px] font-semibold text-[#adc5bf]">Compétences exercées</p> : (
        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[#ecf7f1]">
          <Compass size={17} className="text-[#b0edc4]" aria-hidden="true" /> Ce que tu vas apprendre
        </h2>
      )}
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Compétences exercées">
        {skills.map((skill) => (
          <li key={skill} className={`rounded-full border border-[#78e4e0]/28 bg-[#78e4e0]/8 px-2 py-0.5 font-medium text-[#c5f3ed] ${compact ? "text-[10.5px]" : "text-sm"}`}>{skill}</li>
        ))}
      </ul>
      {!compact && <p className="mt-2 text-base leading-snug text-[#c3d9d3]">{activity}</p>}
    </div>
  );
}
