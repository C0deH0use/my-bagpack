import type { TripPreset } from '../domain/entities';

const DEFAULT_TRIP_TIMESTAMP = '2026-12-31T06:00:00.000Z';

/**
 * Startowe szablony (presety) wyjazdów widoczne od razu w aplikacji,
 * gdy użytkownik nie ma jeszcze zapisanych własnych wyjazdów.
 */
export const DEFAULT_TRIPS: TripPreset[] = [
  {
    id: 'default-weekend',
    name: 'Wyjazd weekendowy',
    icon: '🚗',
    notes: '2–3 dni rodzinnego wyjazdu — bez namiotu, śpiworów i eleganckich ubrań.',
    categoryIds: ['wyjazd', 'spacer'],
    personIds: ['marek', 'aga', 'ania', 'tymek'],
    includeShared: true,
    skippedKeys: [
      // Wspólne — zbędne na krótki weekend
      'wspolne::1', // AirTag do bagażu rejestrowanego
      'wspolne::14', // Menażka
      'wspolne::15', // Namiot duży
      'wspolne::24', // Prześcieradło
      'wspolne::27', // Sól, pieprz i przyprawy
      'wspolne::3', // Gąbka i płyn do mycia naczyń
      'wspolne::32', // Woreczek strunowy na płyny 100ml
      'wspolne::6', // Kapsułki do zmywarki
      'wspolne::srodek_do_prania', // Środek do prania
      'wspolne::238', // Baterie AA/AAA
      'wspolne::239', // Ładowarka do baterii AA/AAA
      // Marek — eleganckie / kempingowe / letnie / narzędzia
      'marek::227', // Garnitur
      'marek::226', // Marynarka
      'marek::koszula', // Koszula
      'marek::custom-1798398801785', // Krawat
      'marek::custom-1798113989366', // Pasek do spodni
      'marek::228', // Buty eleganckie
      'marek::72', // Skrzynia z narzędziami
      'marek::spiwor', // Śpiwór
      'marek::140', // Spodnie krótkie
      'marek::klapki', // Japonki / Klapki
      'marek::stroj_kapielowy', // Strój kąpielowy / Kąpielówki
      'marek::242', // Płaszcz
      // Aga — eleganckie / kempingowe
      'aga::229', // Szpilki
      'aga::sukienka', // Sukienka
      'aga::spodniczka', // Spódniczka
      'aga::spiwor', // Śpiwór
      // Ania — kempingowe / letnie / dodatkowe zabawki
      'ania::120', // Latawiec
      'ania::237', // Loki-toki
      'ania::spiwor', // Śpiwór
      'ania::140', // Spodnie krótkie
      'ania::sukienka', // Sukienka
      'ania::spodniczka', // Spódniczka
      // Tymek — duże akcesoria domowe
      'tymek::163', // Wiaderko do kąpieli
      'tymek::236', // Rożek niemowlęcy
    ],
    quantities: {
      'marek::majtki': 3,
      'marek::skarpetki': 3,
      'marek::139': 1,
      'aga::139': 1,
      'ania::majtki': 3,
      'ania::skarpetki': 3,
      'ania::112': 3,
      'ania::128': 1,
      'tymek::156': 4,
      'tymek::skarpetki': 3,
    },
    easterEggCategoryId: 'wyjazd',
    createdAt: DEFAULT_TRIP_TIMESTAMP,
    updatedAt: DEFAULT_TRIP_TIMESTAMP,
  },
  {
    id: 'default-skates',
    name: 'Wypad na łyżwy',
    icon: '⛸️',
    notes: 'Kilkugodzinne wyjście zimowe — tylko ciepłe ubrania, termos i przekąski.',
    categoryIds: ['zima', 'spacer'],
    personIds: ['marek', 'aga', 'ania', 'tymek'],
    includeShared: true,
    skippedKeys: [
      // Wspólne — noclegowe / łazienkowe / letnie
      'wspolne::238', // Baterie AA/AAA
      'wspolne::239', // Ładowarka do baterii AA/AAA
      'wspolne::4', // Gry karciane
      'wspolne::5', // Grzebień
      'wspolne::6', // Kapsułki do zmywarki
      'wspolne::ladowarka_usbc', // Ładowarka USB-C
      'wspolne::16', // Nożyczki do paznokci
      'wspolne::otwieracz_do_wina', // Otwieracz do wina / Korkociąg
      'wspolne::23', // Przedłużacz
      'wspolne::28', // Szampon
      'wspolne::szczoteczka_elektryczna', // Szczoteczka elektryczna
      'wspolne::pasta_do_zebow', // Pasta do zębów
      'wspolne::31', // Wash Me
      'wspolne::34', // Złodziej
      'wspolne::35', // Żel do mycia twarzy
      'wspolne::36', // Żel pod prysznic
      'wspolne::lekarstwa', // Lekarstwa
      'wspolne::krem_opalanie', // Krem SPF 50
      'wspolne::25', // Repelent na komary
      'wspolne::19', // Piłeczka do rzucania
      // Marek — noclegowe / samochodowe / letnie
      'marek::57', // Ładowarka Apple Watch
      'marek::58', // Łańcuchy samochodowe
      'marek::72', // Skrzynia z narzędziami
      'marek::majtki', // Majtki
      'marek::skarpetki', // Skarpetki
      'marek::242', // Płaszcz
      'marek::lekarstwo_tarczyca', // Lekarstwo - tarczyca
      'marek::139', // Spodnie długie
      'marek::sweter', // Sweter
      'marek::czapka_daszek', // Czapka z daszkiem
      'marek::okulary_sloneczne', // Okulary przeciwsłoneczne
      'marek::kurtka_przeciwdeszczowa', // Kurtka przeciwdeszczowa
      'marek::56', // Lornetka
      'marek::46', // Guma/spodenki windstopper
      // Aga — noclegowe / letnie
      'aga::biustonosz', // Biustonosz
      'aga::lekarstwo_tarczyca', // Lekarstwo - tarczyca
      'aga::139', // Spodnie długie
      'aga::czapka_daszek', // Czapka z daszkiem
      'aga::okulary_sloneczne', // Okulary przeciwsłoneczne
      'aga::kurtka_przeciwdeszczowa', // Kurtka przeciwdeszczowa
      // Ania — noclegowe / codzienne / letnie
      'ania::kapcie', // Kapcie
      'ania::128', // Piżamka do spania
      'ania::majtki', // Majtki
      'ania::skarpetki', // Skarpetki
      'ania::112', // Koszulka (T-shirt)
      'ania::113', // Koszulka długi rękaw
      'ania::139', // Spodnie długie
      'ania::sweter', // Sweter
      'ania::pasta_do_zebow', // Pasta do zębów
      'ania::szczoteczka_elektryczna', // Szczoteczka elektryczna
      'ania::145', // Szczotka do włosów
      'ania::107', // Gumki do włosów
      'ania::138', // Spinki do włosów
      'ania::lekarstwa', // Lekarstwa
      'ania::97', // Blok rysunkowy
      'ania::148', // Zabawki
      'ania::147', // Ulubiona maskotka
      'ania::krem_opalanie', // Krem SPF 50
      'ania::czapka_daszek', // Czapka z daszkiem
      'ania::okulary_sloneczne', // Okulary przeciwsłoneczne
      'ania::kurtka_przeciwdeszczowa', // Kurtka przeciwdeszczowa
      // Tymek — noclegowe
      'tymek::149', // Body
      'tymek::155', // Pajacyki
      'tymek::158', // Płyn do kąpieli
      'tymek::pasta_do_zebow', // Pasta do zębów
      'tymek::151', // Espumisan
      'tymek::236', // Rożek niemowlęcy
      'tymek::skarpetki', // Skarpetki
    ],
    quantities: {
      'marek::102': 1,
      'aga::102': 1,
      'ania::102': 1,
      'ania::133': 2,
      'tymek::156': 2,
      'tymek::157': 1,
      'tymek::159': 1,
      'tymek::232': 1,
      'tymek::235': 1,
    },
    easterEggCategoryId: 'zima',
    createdAt: DEFAULT_TRIP_TIMESTAMP,
    updatedAt: DEFAULT_TRIP_TIMESTAMP,
  },
  {
    id: 'default-bike',
    name: 'Wycieczka rowerowa',
    icon: '🚲',
    notes: 'Wycieczka rowerowa bez noclegu — apteczka, dętki, woda i przekąski.',
    categoryIds: ['rower'],
    personIds: ['marek', 'aga', 'ania', 'tymek'],
    includeShared: true,
    skippedKeys: [
      'wspolne::14', // Menażka — zbędna na jednodniowy wypad
    ],
    quantities: {
      'tymek::156': 2,
    },
    easterEggCategoryId: 'rower',
    createdAt: DEFAULT_TRIP_TIMESTAMP,
    updatedAt: DEFAULT_TRIP_TIMESTAMP,
  },
  {
    id: 'default-ski',
    name: 'Wyjazd na narty',
    icon: '⛷️',
    notes: 'Pełna lista wyjazdowa na stok — narty, kaski, gogle, odzież termiczna, EKUZ i łańcuchy.',
    categoryIds: ['narty'],
    personIds: ['marek', 'aga', 'ania', 'tymek'],
    includeShared: true,
    skippedKeys: [],
    quantities: {},
    easterEggCategoryId: 'narty',
    createdAt: DEFAULT_TRIP_TIMESTAMP,
    updatedAt: DEFAULT_TRIP_TIMESTAMP,
  },
];
