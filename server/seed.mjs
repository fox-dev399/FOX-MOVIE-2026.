/**
 * FOX MOVIE — catalogue international de départ (contenus originaux FOX MOVIE).
 * Les métadonnées importées (TVMaze, AniList, TMDB) viennent s'ajouter via /api/admin/import.
 * Les sources vidéo de démonstration sont des médias libres de droits produits localement.
 */
import { uid, nowIso, parseJson } from './db.mjs';

export const UI_LANGS = [
  ['fr', 'Français', 0], ['ht', 'Kreyòl ayisyen', 0], ['en', 'English', 0], ['es', 'Español', 0],
  ['pt', 'Português', 0], ['de', 'Deutsch', 0], ['it', 'Italiano', 0], ['ar', 'العربية', 1],
];

export const CONTENT_LANGS = [
  ['ko', 'Coréen', '한국어'], ['ja', 'Japonais', '日本語'], ['zh', 'Chinois', '中文'], ['tr', 'Turc', 'Türkçe'],
  ['hi', 'Hindi', 'हिन्दी'], ['th', 'Thaï', 'ไทย'], ['sv', 'Suédois', 'Svenska'],
];

export const CATEGORIES = [
  ['films', 'films', 'film', 'movie', { fr: 'Films', ht: 'Fim', en: 'Movies', es: 'Películas', pt: 'Filmes', de: 'Filme', it: 'Film', ar: 'أفلام' }, { fr: 'Hollywood, Bollywood, cinéma français, africain, caribéen, européen, asiatique et international.', en: 'Hollywood, Bollywood and the cinemas of France, Africa, the Caribbean, Europe, Asia and beyond.' }],
  ['series', 'series', 'tv', 'series', { fr: 'Séries', ht: 'Seri', en: 'Series', es: 'Series', pt: 'Séries', de: 'Serien', it: 'Serie TV', ar: 'مسلسلات' }, { fr: 'Séries américaines, britanniques, françaises, espagnoles, africaines et internationales.', en: 'American, British, French, Spanish, African and international series.' }],
  ['dramas', 'dramas', 'heart', 'series', { fr: 'Dramas', ht: 'Drama', en: 'Dramas', es: 'Dramas', pt: 'Dramas', de: 'Dramen', it: 'Drama', ar: 'دراما' }, { fr: 'Dramas coréens, chinois, japonais, thaïlandais, turcs, indiens et taïwanais.', en: 'Korean, Chinese, Japanese, Thai, Turkish, Indian and Taiwanese dramas.' }],
  ['animes', 'animes', 'spark', 'mixed', { fr: 'Animés', ht: 'Animé', en: 'Anime', es: 'Anime', pt: 'Anime', de: 'Anime', it: 'Anime', ar: 'أنمي' }, { fr: 'Shonen, Shojo, Isekai, Action, Romance, Fantaisie, Aventure, Comédie, Mystère et films d’animation japonais.', en: 'Shonen, Shojo, Isekai, Action, Romance, Fantasy, Adventure, Comedy, Mystery and Japanese animated films.' }],
  ['animations', 'animations', 'star', 'mixed', { fr: 'Animations', ht: 'Animasyon', en: 'Animation', es: 'Animación', pt: 'Animação', de: 'Animation', it: 'Animazione', ar: 'رسوم متحركة' }, { fr: 'Dessins animés, 2D, 3D, pour enfants et familles, séries animées.', en: 'Cartoons, 2D, 3D, kids and family animation, animated series.' }],
  ['documentaires', 'documentaries', 'globe', 'mixed', { fr: 'Documentaires', ht: 'Dokimantè', en: 'Documentaries', es: 'Documentales', pt: 'Documentários', de: 'Dokumentationen', it: 'Documentari', ar: 'وثائقيات' }, { fr: 'Documentaires animaliers, historiques, scientifiques et voyages.', en: 'Wildlife, history, science and travel documentaries.' }],
  ['tv', 'tv', 'mic', 'mixed', { fr: 'TV & Divertissement', ht: 'TV ak Divètisman', en: 'TV & Entertainment', es: 'TV y Entretenimiento', pt: 'TV e Entretenimento', de: 'TV & Unterhaltung', it: 'TV e Intrattenimento', ar: 'تلفزيون وترفيه' }, { fr: 'Téléréalité, divertissement éducatif, jeux et collections spéciales.', en: 'Reality TV, educational entertainment, game shows and special collections.' }],
];

export const GENRES = [
  ['action', { fr: 'Action', ht: 'Aksyon', en: 'Action', es: 'Acción', pt: 'Ação', de: 'Action', it: 'Azione', ar: 'أكشن' }],
  ['adventure', { fr: 'Aventure', ht: 'Avantur', en: 'Adventure', es: 'Aventura', pt: 'Aventura', de: 'Abenteuer', it: 'Avventura', ar: 'مغامرة' }],
  ['animation', { fr: 'Animation', ht: 'Animasyon', en: 'Animation', es: 'Animación', pt: 'Animação', de: 'Animation', it: 'Animazione', ar: 'رسوم متحركة' }],
  ['comedy', { fr: 'Comédie', ht: 'Komedyen', en: 'Comedy', es: 'Comedia', pt: 'Comédia', de: 'Komödie', it: 'Commedia', ar: 'كوميديا' }],
  ['crime', { fr: 'Crime', ht: 'Krim', en: 'Crime', es: 'Crimen', pt: 'Crime', de: 'Krimi', it: 'Crimine', ar: 'جريمة' }],
  ['documentary', { fr: 'Documentaire', ht: 'Dokimantè', en: 'Documentary', es: 'Documental', pt: 'Documentário', de: 'Dokumentation', it: 'Documentario', ar: 'وثائقي' }],
  ['drama', { fr: 'Drame', ht: 'Dram', en: 'Drama', es: 'Drama', pt: 'Drama', de: 'Drama', it: 'Dramma', ar: 'دراما' }],
  ['family', { fr: 'Familial', ht: 'Fanmi', en: 'Family', es: 'Familiar', pt: 'Familiar', de: 'Familie', it: 'Famiglia', ar: 'عائلي' }],
  ['fantasy', { fr: 'Fantaisie', ht: 'Fantazi', en: 'Fantasy', es: 'Fantasía', pt: 'Fantasia', de: 'Fantasie', it: 'Fantasy', ar: 'فانتازيا' }],
  ['history', { fr: 'Histoire', ht: 'Istwa', en: 'History', es: 'Historia', pt: 'História', de: 'Geschichte', it: 'Storia', ar: 'تاريخ' }],
  ['horror', { fr: 'Horreur', ht: 'Lapè', en: 'Horror', es: 'Terror', pt: 'Terror', de: 'Horror', it: 'Horror', ar: 'رعب' }],
  ['music', { fr: 'Musique', ht: 'Mizik', en: 'Music', es: 'Música', pt: 'Música', de: 'Musik', it: 'Musica', ar: 'موسيقى' }],
  ['mystery', { fr: 'Mystère', ht: 'Mistè', en: 'Mystery', es: 'Misterio', pt: 'Mistério', de: 'Mystery', it: 'Mistero', ar: 'غموض' }],
  ['nature', { fr: 'Nature', ht: 'Nati', en: 'Nature', es: 'Naturaleza', pt: 'Natureza', de: 'Natur', it: 'Natura', ar: 'طبيعة' }],
  ['romance', { fr: 'Romance', ht: 'Romans', en: 'Romance', es: 'Romance', pt: 'Romance', de: 'Romanze', it: 'Romantico', ar: 'رومانسية' }],
  ['scifi', { fr: 'Science-Fiction', ht: 'Syans-Fiksyon', en: 'Sci-Fi', es: 'Ciencia Ficción', pt: 'Ficção', de: 'Sci-Fi', it: 'Fantascienza', ar: 'خيال علمي' }],
  ['thriller', { fr: 'Thriller', ht: 'Tris', en: 'Thriller', es: 'Suspense', pt: 'Suspense', de: 'Thriller', it: 'Thriller', ar: 'إثارة' }],
  ['war', { fr: 'Guerre', ht: 'Lagè', en: 'War', es: 'Guerra', pt: 'Guerra', de: 'Krieg', it: 'Guerra', ar: 'حرب' }],
  ['western', { fr: 'Western', en: 'Western', es: 'Western', pt: 'Faroeste', de: 'Western', it: 'Western', ar: 'غربي' }],
  ['reality', { fr: 'Téléréalité', ht: 'Tele-reyalite', en: 'Reality', es: 'Reality', pt: 'Reality', de: 'Reality-TV', it: 'Reality', ar: 'واقعي' }],
  ['short', { fr: 'Tranche de vie', en: 'Slice of life', es: 'Costumbrista', pt: 'Cotidiano', de: 'Alltag', it: 'Vita quotidiana', ar: 'شريحة من الحياة' }],
];

/* Catalogue original FOX MOVIE : [titre, sous-catégorie, pays, langue, année, genres, accroche FR, accroche EN] */
const FILMS = [
  ['Crimson Horizon', 'hollywood', 'US', 'en', 2024, 'action|thriller', 'Une pilote de l’ombre découvre que la tempête qui approche cache une opération d’État.', 'A covert pilot discovers the storm on the horizon hides a state operation.'],
  ['The Last Constellation', 'hollywood', 'US', 'en', 2023, 'scifi|adventure', 'Le dernier vaisseau d’un programme oublié réveille une équipe de navigateurs mythiques.', 'The last vessel of a forgotten program wakes a crew of legendary navigators.'],
  ['Velvet Verdict', 'hollywood', 'US', 'en', 2022, 'drama|crime', 'Une avocate vedette hérite du dossier dont personne ne veut, ni du verdict.', 'A star lawyer inherits the case nobody wants — or the verdict.'],
  ['Neon Requiem', 'hollywood', 'US', 'en', 2025, 'thriller|crime', 'Un détective insomniaque traque un compositeur qui signe ses crimes en néons.', 'An insomniac detective hunts a composer who signs his crimes in neon.'],
  ['Ashes of Liberty', 'hollywood', 'US', 'en', 2021, 'history|drama', 'Deux sœurs opposées par la guerre reconstruisent la ville qui les a vues naître.', 'Two sisters divided by war rebuild the city where they were born.'],
  ['Rang de Monsoon', 'bollywood', 'IN', 'hi', 2024, 'romance|drama', 'À Jaipur, une peintre et un ingénieur des pluies se retrouvent chaque mousson.', 'In Jaipur a painter and a rain engineer meet again with every monsoon.'],
  ['Chakravyuh Express', 'bollywood', 'IN', 'hi', 2023, 'action|adventure', 'Un train de nuit, quarante wagons, une course-poursuite d’un bout à l’autre du pays.', 'One night train, forty carriages, a chase across the entire country.'],
  ['Sitar on the Moon', 'bollywood', 'IN', 'hi', 2022, 'comedy|family', 'Trois musiciens ratés promettent un concert mémorable à leur village — sur la Lune.', 'Three failed musicians promise their village an unforgettable concert — on the Moon.'],
  ['Dil Se Sultan', 'bollywood', 'IN', 'hi', 2025, 'romance|music', 'Un chanteur de rue défie le maître d’un grand orchestre dans une bataille de ghazals.', 'A street singer challenges a great orchestra master in a ghazal duel.'],
  ['Les Ombres de Belleville', 'francais', 'FR', 'fr', 2024, 'thriller|drama', 'Un photographe de quartier capture, sans le savoir, la preuve d’un grand mensonge.', 'A neighbourhood photographer unknowingly captures proof of a grand lie.'],
  ['Un Été à Saint-Malo', 'francais', 'FR', 'fr', 2023, 'romance|drama', 'Deux inconnus se croisent chaque marée basse du même été breton.', 'Two strangers keep meeting at every low tide of one Breton summer.'],
  ['Le Dernier Métro de Minuit', 'francais', 'FR', 'fr', 2025, 'comedy|adventure', 'La dernière rame de nuit embarque un groupe de passagers que rien ne destinait à se sauver.', 'The last night train carries a group of passengers who were never meant to save each other.'],
  ['Ciel de Craie', 'francais', 'BE', 'fr', 2022, 'drama|war', 'Un instituteur belge tient une classe debout pendant l’occupation.', 'A Belgian schoolteacher keeps a classroom alive under occupation.'],
  ['Tambours de Kinshasa', 'africain', 'CD', 'fr', 2023, 'music|drama', 'Une jeune percussionniste transforme un quartier entier en orchestre de résistance.', 'A young drummer turns a whole neighbourhood into a resistance orchestra.'],
  ['Sahel, la promesse du vent', 'africain', 'ML', 'fr', 2024, 'adventure|drama', 'Un cartographe traverse le Sahel pour retrouver la source d’un fleuve disparu.', 'A cartographer crosses the Sahel to find the source of a vanished river.'],
  ['Nuit blanche à Dakar', 'africain', 'SN', 'fr', 2022, 'comedy|romance', 'Une panne d’électricité générale devient la plus longue nuit de confidences de Dakar.', 'A city-wide blackout becomes Dakar’s longest night of confessions.'],
  ['Les Rois de Ouidah', 'africain', 'BJ', 'fr', 2025, 'history|drama', 'La mémoire des royaumes oubliés remonte par la voix d’une gardienne du temple.', 'The memory of forgotten kingdoms rises through the voice of a temple keeper.'],
  ['Kreyòl Sunshine', 'caribeen', 'HT', 'ht', 2024, 'drama|music', 'Une chanteuse de Port-au-Prince emmène son compas jusqu’aux scènes du monde.', 'A singer from Port-au-Prince takes her compas to stages around the world.'],
  ['Port-au-Prince Express', 'caribeen', 'HT', 'ht', 2023, 'action|thriller', 'Un chauffeur de tap-tap devient le seul espoir d’un convoi humanitaire bloqué.', 'A tap-tap driver becomes the only hope for a stranded aid convoy.'],
  ['Lakou, les racines du ciel', 'caribeen', 'HT', 'fr', 2025, 'drama|fantasy', 'Trois générations d’une même cour haïtienne gardent le secret d’un arbre qui brille la nuit.', 'Three generations of one Haitian lakou guard the secret of a tree that glows at night.'],
  ['Mangroves de la Martinique', 'caribeen', 'MQ', 'fr', 2022, 'adventure|nature', 'Un jeune pêcheur et une biologiste protègent les mangroves des grands projets.', 'A young fisherman and a biologist defend the mangroves against big projects.'],
  ['Madrid bajo la lluvia', 'europeen', 'ES', 'es', 2024, 'romance|drama', 'La plaza más triste de Madrid se vuelve el escenario de un amor inesperado.', 'The saddest square in Madrid becomes the stage for an unexpected love.'],
  ['Berlins goldener Schatten', 'europeen', 'DE', 'de', 2023, 'thriller|history', 'Un archiviste découvre un dossier qui n’aurait jamais dû survivre au Mur.', 'An archivist finds a file that should never have survived the Wall.'],
  ['Il treno di mezzanotte', 'europeen', 'IT', 'it', 2025, 'mystery|drama', 'Sur la ligne Naples–Venise, chaque passager ment sur ce qu’il a laissé derrière lui.', 'On the Naples–Venice line, every passenger lies about what they left behind.'],
  ['Lisboa sem tempo', 'europeen', 'PT', 'pt', 2022, 'comedy|romance', 'Une horlogère de Lisbonne décide de remettre son quartier à l’heure.', 'A Lisbon watchmaker decides to put her neighbourhood back in time.'],
  ['Tokyo Glass Blade', 'asiatique', 'JP', 'ja', 2024, 'action|thriller', 'Dans un Tokyo de verre, une escrimeuse de nuit protège un secret industriel.', 'In a Tokyo of glass, a night fencer protects an industrial secret.'],
  ['Seoul Alibi', 'asiatique', 'KR', 'ko', 2023, 'thriller|crime', 'Le meurtre parfait n’a qu’un seul défaut : la caméra du métro s’en souvient.', 'The perfect murder has one flaw: the subway camera remembers it.'],
  ['Shanghai 1937', 'asiatique', 'CN', 'zh', 2025, 'history|drama', 'Un imprimeur et une aristocrate s’associent pour sauver une ville en feu.', 'A printer and an aristocrat join forces to save a burning city.'],
  ['Istanbul Gizem', 'asiatique', 'TR', 'tr', 2022, 'mystery|adventure', 'Un guide touristique lit un message codé sur les mosaïques de la Sainte-Sophie.', 'A tour guide reads a coded message in the mosaics of Hagia Sophia.'],
  ['Deserto vermelho', 'international', 'BR', 'pt', 2024, 'western|adventure', 'La terreur du sertão rencontre une shérif qui refuse de reculer.', 'The terror of the sertão meets a sheriff who refuses to step back.'],
  ['La tierra que baila', 'international', 'MX', 'es', 2023, 'drama|music', 'Un groupe de danse folklorique porte l’espoir d’un village entier jusqu’à la capitale.', 'A folk dance troupe carries a whole village’s hope to the capital.'],
  ['Southern Cross Rising', 'international', 'AU', 'en', 2025, 'scifi|drama', 'Une station isolée du désert australien capte un signal qui répond en temps réel.', 'An isolated Australian outback station catches a signal that answers in real time.'],
];

const SERIES = [
  ['Empire of Glass', 'american', 'US', 'en', 2024, 'drama|thriller', 'Une famille au pouvoir dans les gratte-ciels de New York voit tomber son dernier allié.', 'A New York skyscraper dynasty loses its last ally and starts to crack.'],
  ['Sector 9', 'american', 'US', 'en', 2023, 'scifi|thriller', 'Un quartier sous loi privée découvre que la police vend ses propres statistiques.', 'A privately policed district discovers its force is selling its own statistics.'],
  ['The Gold Coast', 'american', 'US', 'en', 2025, 'crime|drama', 'Deux familles, un port, un accord secret qui tient depuis trente ans.', 'Two families, one harbour, one secret agreement held for thirty years.'],
  ['Blackwood Manor', 'british', 'GB', 'en', 2024, 'mystery|drama', 'Chaque pièce du manoir contient une lettre que personne ne devait lire.', 'Every room of the manor holds a letter nobody was meant to read.'],
  ['Crown & Compass', 'british', 'GB', 'en', 2022, 'history|adventure', 'Un cartographe de la Couronne et une navigatrice tracent les frontières d’un nouveau monde.', 'A royal cartographer and a navigator draw the borders of a new world.'],
  ['Rive Gauche', 'french', 'FR', 'fr', 2024, 'drama|romance', 'Un immeuble, quatre appartements, une seule histoire qui se répète en 1968 et en 2024.', 'One building, four flats, a single story repeating itself in 1968 and 2024.'],
  ['Brigade Nocturne', 'french', 'FR', 'fr', 2023, 'crime|thriller', 'Une unité de nuit parisienne résout ce que la journée refuse d’enregistrer.', 'A Paris night squad solves what the daytime refuses to record.'],
  ['Corazón de ceniza', 'spanish', 'ES', 'es', 2025, 'drama|mystery', 'À Valence, une famille découvre qu’un legs cache un nom effacé par le temps.', 'In Valencia a family learns that an inheritance hides a forgotten name.'],
  ['Lagos Nights', 'african', 'NG', 'en', 2023, 'drama|romance', 'Un producteur de musique et une avocate se disputent la bande-son de Lagos.', 'A music producer and a lawyer fight over the soundtrack of Lagos.'],
  ['Les Griots du Fleuve', 'african', 'SN', 'fr', 2024, 'history|drama', 'Une école de griots écoute, transmet et réveille un fleuve.', 'A school of griots listens, transmits, and wakes a river.'],
  ['Santuario', 'international', 'BR', 'pt', 2024, 'thriller|drama', 'Un sanctuaire amazonien abrite plus de secrets qu’une capitale.', 'An Amazon sanctuary hides more secrets than a capital city.'],
  ['Mumbai Monsoon', 'international', 'IN', 'hi', 2025, 'drama|romance', 'Deux familles rivales partagent un train de banlieue et une promesse.', 'Two rival families share a commuter train and a promise.'],
  ['Manila Beat', 'international', 'PH', 'en', 2022, 'action|crime', 'Un DJ de Manille mixe des preuves qui font tomber un cartel local.', 'A Manila DJ mixes evidence that brings down a local cartel.'],
];

const DRAMAS = [
  ['Fleur de Minuit', 'coreen', 'KR', 'ko', 2024, 'romance|fantasy', 'Une fleur qui ne s’ouvre qu’à minuit relie deux inconnus par-delà leur sommeil.', 'A flower that blooms only at midnight links two strangers across sleep.'],
  ['Le Serment de Han River', 'coreen', 'KR', 'ko', 2023, 'drama|thriller', 'Deux avocats de Séoul jurent de rouvrir un dossier vieux de vingt ans.', 'Two Seoul lawyers swear to reopen a twenty-year-old case.'],
  ['Café de Séoul 1988', 'coreen', 'KR', 'ko', 2025, 'romance|short', 'Un petit café du quartier de Mapo garde les carnets des amoureux.', 'A tiny Mapo café keeps the notebooks of its lovers.'],
  ['Lune sur Chongqing', 'chinois', 'CN', 'zh', 2024, 'romance|history', 'Sur les rives du fleuve, une famille garde la mémoire d’un siècle de lune.', 'Beside the river a family keeps the memory of a century of moons.'],
  ['La Lame d’Immortel', 'chinois', 'CN', 'zh', 2023, 'fantasy|action', 'Un disciple maladroit hérite d’une épée qui choisit son propre destin.', 'A clumsy disciple inherits a sword that chooses its own fate.'],
  ['Jade & Poussière', 'chinois', 'CN', 'zh', 2025, 'drama|mystery', 'Un antiquaire de Pékin découvre une pièce qui ne devrait pas exister.', 'A Beijing antique dealer finds a piece that should not exist.'],
  ['Sakura Station', 'japonais', 'JP', 'ja', 2024, 'romance|short', 'Chaque printemps, deux navetteurs se retrouvent sur le même quai numéro 4.', 'Every spring two commuters meet again on platform four.'],
  ['Le Détective de Kyoto', 'japonais', 'JP', 'ja', 2023, 'mystery|crime', 'Un détective à la retraite résout les affaires sans jamais quitter son quartier.', 'A retired detective solves cases without ever leaving his neighbourhood.'],
  ['Bangkok Sourire', 'thailandais', 'TH', 'th', 2025, 'romance|comedy', 'Une chroniqueuse timide doit sourire à toute la ville pendant un mois.', 'A shy columnist must smile at the whole city for a month.'],
  ['Le Lotus Rouge', 'thailandais', 'TH', 'th', 2022, 'drama|action', 'Une golfeure de boxe thaïe se bat pour reprendre l’école de son père.', 'A muay thai fighter fights to take back her father’s school.'],
  ['Istanbul Bosphore', 'turc', 'TR', 'tr', 2024, 'drama|romance', 'Deux rives, deux vies, un ferry de 7 heures du matin.', 'Two shores, two lives, one 7 a.m. ferry.'],
  ['Le Conte d’Anatolie', 'turc', 'TR', 'tr', 2023, 'history|adventure', 'Un conteur parcourt l’Anatolie pour retrouver un poème perdu.', 'A storyteller crosses Anatolia to find a lost poem.'],
  ['Jaipur Monsoon', 'indien', 'IN', 'hi', 2025, 'romance|family', 'Un mariage arrangé et trois moussons plus tard, tout le monde a changé.', 'One arranged wedding and three monsoons later, everyone has changed.'],
  ['Le Marchand de Bombay', 'indien', 'IN', 'hi', 2023, 'drama|crime', 'Un négociant en épices lutte entre son empire et sa conscience.', 'A spice trader fights between his empire and his conscience.'],
  ['L’Île aux Lucioles', 'taiwanais', 'TW', 'zh', 2024, 'romance|drama', 'Une biologiste et un pêcheur protègent la baie où naissent les lucioles.', 'A biologist and a fisherman protect the bay where fireflies are born.'],
  ['Taipei Neuf', 'taiwanais', 'TW', 'zh', 2022, 'mystery|thriller', 'Neuf étages, neuf locataires, une seule précieuse vérité.', 'Nine floors, nine tenants, one precious truth.'],
];

const ANIMES = [
  ['Lame de l’Aube', 'shonen', 'JP', 'ja', 2024, 'action|adventure', 'Un apprenti forgeron part à la recherche des sept lames du soleil levant.', 'An apprentice smith searches for the seven blades of the rising sun.'],
  ['Kaizen Rush', 'shonen', 'JP', 'ja', 2023, 'action|comedy', 'Un lycéen obstiné veut battre le record de vitesse de sa ville entière.', 'A stubborn student wants to break the whole town’s speed record.'],
  ['Hoshizora Wedding', 'shojo', 'JP', 'ja', 2024, 'romance|drama', 'Une étudiante en astronomie promet de se marier sous un ciel jamais observé.', 'An astronomy student vows to marry under a sky never seen before.'],
  ['Glass Heart Academy', 'shojo', 'JP', 'ja', 2023, 'romance|short', 'Dans une académie de verre, chaque élève porte un cœur visible.', 'At a glass academy every student wears a visible heart.'],
  ['Le Royaume du Second Souffle', 'isekai', 'JP', 'ja', 2025, 'fantasy|adventure', 'Un médecin réincarné dans un royaume sans hôpital réinvente la guérison.', 'A doctor reincarnated in a kingdom without hospitals reinvents healing.'],
  ['Réincarné en Marchand d’Étoiles', 'isekai', 'JP', 'ja', 2024, 'comedy|fantasy', 'Un comptable négocie des constellations contre un royaume endetté.', 'An accountant trades constellations against a debt-ridden kingdom.'],
  ['Neon Ronin', 'action', 'JP', 'ja', 2024, 'action|scifi', 'Un samouraï sans maître protège une cité entièrement néon.', 'A masterless samurai protects a city built entirely of neon.'],
  ['Sakura Blade', 'action', 'JP', 'ja', 2022, 'action|romance', 'Deux escrimeurs rivaux gardent le même secret sous les cerisiers.', 'Two rival fencers keep the same secret under the cherry trees.'],
  ['Café des cœurs battants', 'romance', 'JP', 'ja', 2025, 'romance|short', 'Un café où chaque tasse raconte la rencontre de deux clients.', 'A café where each cup tells the story of two customers meeting.'],
  ['Le Fantôme du Lac', 'mystere', 'JP', 'ja', 2023, 'mystery|drama', 'Une classe enquête sur la légende d’un lac qui rend les souvenirs.', 'A class investigates the legend of a lake that gives memories back.'],
  ['Dragons de verre', 'fantaisie', 'JP', 'ja', 2024, 'fantasy|adventure', 'Une souffleuse de verre fabrique des dragons pour sauver son village.', 'A glassblower creates dragons to save her village.'],
  ['Trains de l’Au-delà', 'aventure', 'JP', 'ja', 2022, 'adventure|fantasy', 'Un contrôleur ferroviaire conduit un train qui traverse les mondes.', 'A rail conductor drives a train that crosses through worlds.'],
  ['Kitsune et la Lune', 'film-animation', 'JP', 'ja', 2024, 'fantasy|adventure', 'Un renard à neuf queues confie sa dernière étoile à une enfant.', 'A nine-tailed fox entrusts its last star to a child.', 'movie'],
  ['Le Château des Mille Vents', 'film-animation', 'JP', 'ja', 2023, 'adventure|romance', 'Deux orphelins libèrent les vents retenus dans les tours d’un château volant.', 'Two orphans free the winds held inside the towers of a flying castle.', 'movie'],
  ['Alpha et Oméga, l’Éveil', 'film-animation', 'JP', 'ja', 2025, 'action|scifi', 'Deux pilotes ennemis doivent partager un prototype qui les dépasse.', 'Two enemy pilots must share a prototype beyond their control.', 'movie'],
];

const ANIMATIONS = [
  ['Les Aventures de Pipo le Panda', 'enfants', 'CN', 'zh', 2024, 'family|comedy', 'Pipo le panda apprend à partager sa forêt de bambous avec ses voisins.', 'Pipo the panda learns to share his bamboo forest with his neighbours.'],
  ['La Forêt des Petits Héros', 'enfants', 'FR', 'fr', 2023, 'family|adventure', 'Quatre jeunes animaux fondent une équipe de secours dans la forêt.', 'Four young animals form a rescue team in the forest.'],
  ['Astro-Chiens', 'familiale', 'US', 'en', 2024, 'family|scifi', 'Une meute de chiens astronautes explore les canapés de la galaxie.', 'A pack of astro-dogs explores the sofas of the galaxy.'],
  ['Les Gardiens du Potager', 'enfants', 'FR', 'fr', 2022, 'family|comedy', 'Un potager entier se mobilise contre la sècheresse de l’été.', 'An entire vegetable garden rallies against the summer drought.'],
  ['Robo-Famille', 'familiale', 'US', 'en', 2025, 'family|scifi', 'Une famille recomposée compte désormais deux humains et trois robots.', 'A blended family now counts two humans and three robots.'],
  ['Capitaine Plume', 'serie-animee', 'FR', 'fr', 2024, 'family|adventure', 'Un perroquet corsaire pilote un navire volant au-dessus des océans.', 'A pirate parrot captains a flying ship above the oceans.'],
  ['Les Robots de Voisins', 'serie-animee', 'JP', 'ja', 2023, 'comedy|family', 'Trois robots de ménage en ont assez de tout ranger.', 'Three cleaning robots have had enough of tidying up.'],
];

const DOCS = [
  ['Planète Bleue : les derniers glaciers', 'nature', 'FR', 'fr', 2024, 'nature|documentary', 'Une expédition filme la mémoire de la glace avant qu’elle ne disparaisse.', 'An expedition films the memory of ice before it disappears.'],
  ['Royaumes cachés', 'animaux', 'GB', 'en', 2023, 'nature|documentary', 'Des caméras invisibles racontent la vie secrète des animaux reclus.', 'Invisible cameras reveal the hidden lives of reclusive animals.', 'series'],
  ['Les Bâtisseurs de l’Histoire', 'histoire', 'FR', 'fr', 2024, 'history|documentary', 'Les mains anonymes derrière les monuments les plus célèbres.', 'The anonymous hands behind the most famous monuments.', 'series'],
  ['Les Secrets de la Voie Lactée', 'science', 'US', 'en', 2025, 'scifi|documentary', 'Les nouveaux télescopes relisent la carte de notre galaxie.', 'New telescopes rewrite the map of our galaxy.'],
  ['Les Routes de la Soie modernes', 'voyage', 'CN', 'zh', 2023, 'adventure|documentary', 'Un périple contemporain sur les traces des caravanes marchandes.', 'A contemporary journey along the tracks of merchant caravans.', 'series'],
  ['Mémoires d’Haïti', 'histoire', 'HT', 'fr', 2023, 'history|documentary', 'Des archives inédites racontent la naissance de la première république noire.', 'Unpublished archives tell the birth of the first black republic.'],
  ['Océans : le chant des baleines', 'animaux', 'AU', 'en', 2022, 'nature|documentary', 'Un cétologue suit les baleines qui chantent d’un hémisphère à l’autre.', 'A cetologist follows the whales that sing from one hemisphere to the other.'],
  ['Intelligence artificielle : promesses et périls', 'science', 'DE', 'de', 2025, 'scifi|documentary', 'Chercheurs et philosophes débattent de la machine qui apprend toute seule.', 'Researchers and philosophers debate the machine that learns on its own.'],
];

const TV = [
  ['Talents du Monde', 'divertissement', 'FR', 'fr', 2025, 'music|reality', 'Des artistes de douze pays se rencontrent sur une seule scène.', 'Artists from twelve countries meet on a single stage.', 'series'],
  ['Chefs en Feu', 'tele-realite', 'FR', 'fr', 2024, 'comedy|reality', 'Huit cuisiniers amateurs s’affrontent dans une cuisine de quartier.', 'Eight amateur cooks duel in a neighbourhood kitchen.', 'series'],
  ['Le Grand Défi des Familles', 'divertissement', 'US', 'en', 2024, 'family|reality', 'Des familles relèvent des défis qui se jouent en équipe.', 'Families take on challenges that can only be won together.', 'series'],
  ['Survivre Ensemble', 'tele-realite', 'BR', 'pt', 2023, 'reality|adventure', 'Des inconnus apprennent à construire un camp dans la forêt.', 'Strangers learn to build a camp in the forest.', 'series'],
  ['Les Clefs du Savoir', 'educatif', 'FR', 'fr', 2024, 'documentary|short', 'Chaque épisode éclaire une énigme de la vie quotidienne.', 'Each episode lights up one riddle of everyday life.', 'series'],
  ['Gala FOX MOVIE : Nuit d’Or', 'collections', 'FR', 'fr', 2025, 'music|family', 'La grande soirée qui célèbre le cinéma gratuit et le public du monde entier.', 'The grand gala celebrating free cinema and audiences worldwide.'],
];

const EP_POOL = [
  ['Le Seuil', 'The Threshold'], ['Nuit d’Or', 'Golden Night'], ['Le Choix', 'The Choice'], ['Ligne Bleue', 'Blue Line'],
  ['La Promesse', 'The Promise'], ['Vent Contraire', 'Headwind'], ['Le Message', 'The Message'], ['Sous la Cendre', 'Under the Ashes'],
  ['Le Témoin', 'The Witness'], ['Écho', 'Echo'], ['Le Pacte', 'The Pact'], ['Dernier Recours', 'Last Resort'],
  ['La Rivière', 'The River'], ['Ciel Ouvert', 'Open Sky'], ['Le Doute', 'The Doubt'], ['Sans Retour', 'No Return'],
  ['La Fête', 'The Feast'], ['L’Ombre', 'The Shadow'], ['Le Départ', 'Departure'], ['La Vérité', 'The Truth'],
  ['Le Premier Pas', 'First Step'], ['Le Silence', 'The Silence'], ['Le Rendez-vous', 'The Assignation'], ['Retrouvailles', 'Reunion'],
];

const PEOPLE_POOL = {
  en: ['Marcus Hale', 'Elena Whitfield', 'Jonas Carter', 'Priya Anand', 'Daniel Okafor', 'Sofia Marín', 'Liam Brooks', 'Nora Kingsley', 'Owen Reyes', 'Chloe Bennett'],
  fr: ['Camille Rousseau', 'Théo Marchand', 'Fatou Diallo', 'Jean-Baptiste Leroy', 'Adèle Fontaine', 'Samuel Nkosi', 'Inès Delacroix', 'Marc Vasseur', 'Ludivine Borel', 'Yannick Toussaint'],
  es: ['Lucía Herrera', 'Mateo Salazar', 'Valeria Ruiz', 'Iker Montoya', 'Camila Duarte', 'Javier Pardo', 'Elena Cordero', 'Diego Navarro'],
  pt: ['Mariana Alves', 'Tiago Moreira', 'Beatriz Cardoso', 'Rafael Pinto', 'Joana Ribeiro', 'Caio Bastos', 'Núria Tavares'],
  it: ['Giulia Romano', 'Marco Bellini', 'Chiara Rossetti', 'Alessio Conti', 'Bianca Ferri'],
  de: ['Lena Hoffmann', 'Jonas Krüger', 'Mia Schuster', 'Felix Braun', 'Charlotte Vogel'],
  ar: ['Karim El Amrani', 'Lina Haddad', 'Omar Chebbi', 'Nadia Mansour', 'Youssef Tazi'],
  ko: ['Kim Seo-yeon', 'Park Ji-hoon', 'Lee Ha-eun', 'Choi Min-jae', 'Jung Soo-hyun'],
  ja: ['Akira Tanaka', 'Yuki Nakamura', 'Hana Sato', 'Ren Takahashi', 'Mio Kobayashi'],
  zh: ['Li Wei', 'Zhang Yu', 'Chen Mei', 'Liu Hao', 'Wang Xin'],
  hi: ['Arjun Mehra', 'Priya Nair', 'Rohan Kapoor', 'Ananya Sharma', 'Vikram Desai'],
  th: ['Niran Chaiya', 'Mali Srisuk', 'Krit Wongsa', 'Pim Saelim'],
  tr: ['Emre Yilmaz', 'Selin Kaya', 'Kerem Demir', 'Elif Aydin'],
  ht: ['Ricardo Jean-Baptiste', 'Nadège Saint-Vil', 'Frantz Désir', 'Guiteau Pierre', 'Carla Étienne', 'Woodly Auguste'],
};

const CLOSERS = {
  fr: [
    'Un récit chorégraphié pour le grand écran, entre lumière dorée et silences tendus.',
    'Une histoire où chaque plan compte, portée par une mise en scène somptueuse.',
    'Le genre se réinvente ici avec émotion, rythme et une vraie élégance visuelle.',
    'La caméra demeure au plus près des personnages, du premier éclat jusqu’au dernier souffle.',
  ],
  en: [
    'A story choreographed for the big screen, between golden light and tense silences.',
    'Every shot counts in a tale carried by lavish, confident staging.',
    'The genre is reinvented here with emotion, rhythm and genuine visual elegance.',
    'The camera stays close to its characters from first spark to final breath.',
  ],
};

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function slugify(s) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

const SUB_LABELS = { fr: 'Français', en: 'English', es: 'Español', ht: 'Kreyòl ayisyen', pt: 'Português', de: 'Deutsch', it: 'Italiano', ar: 'العربية', ko: '한국어', ja: '日本語', zh: '中文', tr: 'Türkçe', hi: 'हिन्दी' };

/** Construit le catalogue de départ si la base est vide. */
export function seedCatalog(db) {
  const existing = db.get('SELECT COUNT(*) AS n FROM movies');
  if (existing && existing.n > 0) return { seeded: false };

  const now = nowIso();
  db.tx(() => {
    // Langues
    for (const [code, name, rtl] of UI_LANGS) {
      db.run('INSERT INTO languages (code, name, native_name, ui_available, rtl) VALUES (?,?,?,?,?)', [code, name, name, 1, rtl]);
    }
    for (const [code, name, native] of CONTENT_LANGS) {
      db.run('INSERT INTO languages (code, name, native_name, ui_available, rtl) VALUES (?,?,?,?,?)', [code, name, native, 0, 0]);
    }
    // Catégories
    CATEGORIES.forEach(([id, slug, icon, media_kind, name_i18n, desc], i) => {
      db.run('INSERT INTO categories (id, slug, name_key, name_i18n, description_i18n, icon, sort_order, media_kind) VALUES (?,?,?,?,?,?,?,?)', [
        id, slug, `category.${id}`, JSON.stringify(name_i18n), JSON.stringify(desc), icon, i, media_kind,
      ]);
    });
    // Genres
    const genreMap = {};
    GENRES.forEach(([slug, i18n], i) => {
      const id = `gn_${slug}`;
      genreMap[slug] = id;
      db.run('INSERT INTO genres (id, slug, name_i18n) VALUES (?,?,?)', [id, slug, JSON.stringify(i18n)]);
    });

    const peopleCache = {};
    const personId = (name) => peopleCache[name] || (peopleCache[name] = `pp_${slugify(name)}`);

    const addCredits = (mediaType, refId, lang, seedKey, director) => {
      const pool = PEOPLE_POOL[lang] || PEOPLE_POOL.en;
      const h = hashStr(seedKey);
      const dirName = pool[h % pool.length];
      const dir = { name: dirName, role: 'director' };
      if (!peopleCache[dirName]) {
        peopleCache[dirName] = personId(dirName);
        db.run('INSERT INTO people (id, name, role) VALUES (?,?,?)', [peopleCache[dirName], dirName, 'director']);
      }
      db.run('INSERT INTO credits (id, media_type, movie_id, series_id, person_id, credit_role) VALUES (?,?,?,?,?,?)', [
        uid('cr'), mediaType, mediaType === 'movie' ? refId : null, mediaType === 'series' ? refId : null, peopleCache[dirName], 'director',
      ]);
      for (let k = 0; k < 4; k++) {
        const nm = pool[(h + (k + 1) * 7) % pool.length];
        if (!peopleCache[nm]) {
          peopleCache[nm] = personId(nm);
          db.run('INSERT INTO people (id, name, role) VALUES (?,?,?)', [peopleCache[nm], nm, 'actor']);
        }
        db.run('INSERT INTO credits (id, media_type, movie_id, series_id, person_id, credit_role) VALUES (?,?,?,?,?,?)', [
          uid('cr'), mediaType, mediaType === 'movie' ? refId : null, mediaType === 'series' ? refId : null, peopleCache[nm], 'cast',
        ]);
      }
      return dirName;
    };

    const addGenres = (mediaType, refId, list) => {
      for (const g of list) {
        const gid = genreMap[g];
        if (!gid) continue;
        db.run('INSERT INTO title_genres (id, media_type, movie_id, series_id, genre_id) VALUES (?,?,?,?,?)', [
          uid('tg'), mediaType, mediaType === 'movie' ? refId : null, mediaType === 'series' ? refId : null, gid,
        ]);
      }
    };

    const fullSynopsis = (entry, idx) => {
      const [title, , , lang, , , fr, en] = entry;
      const f = CLOSERS.fr[hashStr(title + idx) % CLOSERS.fr.length];
      const e = CLOSERS.en[hashStr(title + 'e' + idx) % CLOSERS.en.length];
      return {
        fr: `${fr} ${f}`,
        en: `${en} ${e}`,
        es: `${en} ${e}`,
        ht: `${fr} ${f}`,
        pt: `${en} ${e}`,
        de: `${en} ${e}`,
        it: `${en} ${e}`,
        ar: `${en} ${e}`,
      };
    };

    const demoSubs = ['fr', 'en', 'es', 'ht', 'pt'];

    const addVideoBundle = (mediaType, refId) => {
      const ins = (label, url, format, quality, audio, isDefault) => {
        db.run(
          `INSERT INTO video_sources (id, media_type, movie_id, episode_id, label, url, format, quality, audio_langs, subtitle_langs, is_demo, is_default, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            uid('vs'), mediaType, mediaType === 'movie' ? refId : null, mediaType === 'episode' ? refId : null,
            label, url, format, quality, JSON.stringify(audio), JSON.stringify(demoSubs), 1, isDefault, now,
          ],
        );
      };
      ins('Flux adaptatif FOX (HLS)', '/media/hls/master.m3u8', 'hls', 'Auto', ['fr', 'en', 'es'], 1);
      ins('Haute définition (MP4)', '/media/ident-720.mp4', 'mp4', '720p', ['fr'], 0);
      ins('Économie de données (MP4)', '/media/ident-480.mp4', 'mp4', '480p', ['fr'], 0);
      for (const code of demoSubs) {
        db.run('INSERT INTO subtitles (id, media_type, movie_id, episode_id, lang, label, src, is_default) VALUES (?,?,?,?,?,?,?,?)', [
          uid('st'), mediaType, mediaType === 'movie' ? refId : null, mediaType === 'episode' ? refId : null,
          code, SUB_LABELS[code], `/subs/${code}.vtt`, code === 'fr' ? 1 : 0,
        ]);
      }
    };

    let movieSeq = 0;
    let seriesSeq = 0;

    const insertMovie = (catId, entry, idx) => {
      const [title, sub, country, lang, year, genres, fr, en] = entry;
      const id = `mv${String(++movieSeq).padStart(4, '0')}`;
      const slug = slugify(title) || id;
      const h = hashStr(title);
      const rating = Math.round((6.6 + (h % 28) / 10) * 10) / 10;
      const popularity = 40 + (h % 60);
      const runtime = 88 + (h % 52);
      const i18n = {
        title: { fr: title, en: title, es: title, pt: title, de: title, it: title, ar: title },
        overview: fullSynopsis(entry, idx),
      };
      const director = addCredits('movie', id, lang, title, 'director');
      db.run(
        `INSERT INTO movies (id, slug, category_id, title, i18n, release_date, runtime_minutes, country, original_language, content_rating, vote_average, popularity, subcategory, status, source_provider, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, slug, catId, title, JSON.stringify(i18n), `${year}-${String(3 + (h % 8)).padStart(2, '0')}-${String(5 + (h % 20)).padStart(2, '0')}`, runtime, country, lang, 'Tous publics', rating, popularity, sub, 'published', 'fox-original', now, now],
      );
      addGenres('movie', id, genres.split('|'));
      addVideoBundle('movie', id);
      db.run('INSERT INTO movie_directors_meta (key) VALUES (?) ON CONFLICT DO NOTHING', []).catch?.(() => {});
      return { id, director, rating, popularity };
    };

    const insertSeriesLike = (catId, entry) => {
      const [title, sub, country, lang, year, genres, fr, en, forcedKind] = entry;
      const id = `sr${String(++seriesSeq).padStart(4, '0')}`;
      const slug = slugify(title) || id;
      const h = hashStr(title);
      const rating = Math.round((6.8 + (h % 25) / 10) * 10) / 10;
      const popularity = 45 + (h % 55);
      const i18n = {
        title: { fr: title, en: title, es: title, pt: title, de: title, it: title, ar: title },
        overview: fullSynopsis(entry, seriesSeq),
      };
      addCredits('series', id, lang, title, 'director');
      const seasonCount = sub === 'film-animation' ? 0 : 2 + (h % 2);
      db.run(
        `INSERT INTO series (id, slug, category_id, title, i18n, first_air_date, last_air_date, country, original_language, content_rating, vote_average, popularity, subcategory, air_status, status, source_provider, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, slug, catId, title, JSON.stringify(i18n), `${year}-${String(1 + (h % 9)).padStart(2, '0')}-12`, `${year + Math.max(1, seasonCount - 1)}-11-20`, country, lang, 'Tous publics', rating, popularity, sub, 'ended', 'published', 'fox-original', now, now],
      );
      addGenres('series', id, genres.split('|'));
      for (let s = 1; s <= seasonCount; s++) {
        const seasonId = `${id}_s${s}`;
        db.run('INSERT INTO seasons (id, series_id, season_number, title_i18n, overview_i18n, release_date) VALUES (?,?,?,?,?,?)', [
          seasonId, id, s,
          JSON.stringify({ fr: `Saison ${s}`, en: `Season ${s}`, es: `Temporada ${s}`, ht: `Sezon ${s}`, pt: `Temporada ${s}`, de: `Staffel ${s}`, it: `Stagione ${s}`, ar: `الموسم ${s}` }),
          JSON.stringify({ fr: `${title} — saison ${s}. ${fr}`, en: `${title} — season ${s}. ${en}` }),
          `${year + s - 1}-${String(1 + (h % 9)).padStart(2, '0')}-12`,
        ]);
        const epCount = 6;
        for (let e = 1; e <= epCount; e++) {
          const epId = `${seasonId}_e${e}`;
          const [epTitleFr, epTitleEn] = EP_POOL[(h + s * 3 + e * 5) % EP_POOL.length];
          db.run(
            `INSERT INTO episodes (id, series_id, season_id, episode_number, title_i18n, overview_i18n, runtime_minutes, air_date)
             VALUES (?,?,?,?,?,?,?,?)`,
            [
              epId, id, seasonId, e,
              JSON.stringify({ fr: `Épisode ${e} — ${epTitleFr}`, en: `Episode ${e} — ${epTitleEn}` }),
              JSON.stringify({ fr: `Saison ${s}, épisode ${e}. ${fr}`, en: `Season ${s}, episode ${e}. ${en}` }),
              38 + ((h + e) % 20),
              `${year + s - 1}-${String(1 + (h % 9)).padStart(2, '0')}-${String(2 + e * 3).padStart(2, '0')}`,
            ],
          );
          addVideoBundle('episode', epId);
        }
      }
      return { id, rating, popularity, seasonCount };
    };

    for (const [catId, entries] of [['films', FILMS], ['series', SERIES], ['dramas', DRAMAS]]) {
      entries.forEach((entry, i) => {
        if (catId === 'films') insertMovie(catId, entry, i);
        else insertSeriesLike(catId, entry);
      });
    }
    // Catégories mixtes : le champ optionnel 'movie' force le format film.
    for (const [catId, entries] of [['animes', ANIMES], ['animations', ANIMATIONS], ['documentaires', DOCS], ['tv', TV]]) {
      entries.forEach((entry, i) => {
        if (entry[8] === 'movie') insertMovie(catId, entry, i);
        else insertSeriesLike(catId, entry);
      });
    }

    // Contenus mis en vedette (hero de la page d'accueil)
    const featured = db.all("SELECT 'movie' AS media_type, id FROM movies WHERE category_id IN ('films') ORDER BY popularity DESC LIMIT 3");
    const featuredSeries = db.all("SELECT 'series' AS media_type, id FROM series WHERE category_id IN ('dramas') ORDER BY popularity DESC LIMIT 2");
    [...featured, ...featuredSeries].forEach((row, i) => {
      db.run('INSERT INTO featured_content (id, media_type, movie_id, series_id, badge, sort_order, active, created_at) VALUES (?,?,?,?,?,?,?,?)', [
        uid('ft'), row.media_type, row.media_type === 'movie' ? row.id : null, row.media_type === 'series' ? row.id : null,
        i === 0 ? 'À LA UNE' : i === 1 ? 'NOUVEAUTÉ' : 'SÉLECTION FOX', i, 1, now,
      ]);
    });

    // Compte administrateur + compte de démonstration
    // (mots de passe dérivés avec scrypt — voir server/auth.mjs ; insérés ici après hachage par l'appelant)
    db.run("INSERT INTO meta (key, value) VALUES ('seeded_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [now]);
  });

  return { seeded: true };
}
