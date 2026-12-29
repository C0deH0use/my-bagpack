export interface GalleryImage {
  id: string;
  name: string;
  category: string;
  url: string;
}

export const GALLERY_IMAGES: GalleryImage[] = [
  // ——— ☕ Termosy & Naczynia termiczne & Biwak ———
  { id: 'bidon', name: 'Bidon turystyczny / rowerowy', category: 'Termosy & Kuchnia', url: '/items/bidon.jpg' },
  { id: 'termos', name: 'Termos turystyczny', category: 'Termosy & Kuchnia', url: '/items/termos.jpg' },
  { id: 'kubek_termiczny', name: 'Kubek termiczny z ustnikiem', category: 'Termosy & Kuchnia', url: '/items/kubek_termiczny.jpg' },
  { id: 'termos_obiadowy', name: 'Termos obiadowy (food jar)', category: 'Termosy & Kuchnia', url: '/items/termos_obiadowy.jpg' },
  { id: 'menazka', name: 'Menażka turystyczna (zestaw biwakowy)', category: 'Termosy & Kuchnia', url: '/items/menazka.jpg' },
  { id: 'jedzenie_aga', name: 'Jedzenie na podróż (wariant 1)', category: 'Termosy & Kuchnia', url: '/items/jedzenie_na_podroz_custom_1798113798920.jpg' },
  { id: 'jedzenie_marek', name: 'Jedzenie na podróż (wariant 2)', category: 'Termosy & Kuchnia', url: '/items/jedzenie_na_podroz_custom_1798113820003.jpg' },
  { id: 'jedzenie_tymek', name: 'Jedzenie na podróż (wariant 3)', category: 'Termosy & Kuchnia', url: '/items/jedzenie_na_podroz_custom_1798113844081.jpg' },
  { id: 'jedzenie_ania', name: 'Jedzenie na podróż (wariant 4)', category: 'Termosy & Kuchnia', url: '/items/jedzenie_na_podroz_custom_1798114615324.jpg' },

  // ——— 🍾 Korkociągi & Narzędzia ———
  { id: 'scyzoryk', name: 'Scyzoryk turystyczny (wielofunkcyjny)', category: 'Akcesoria & Narzędzia', url: '/items/scyzoryk.jpg' },
  { id: 'otwieracz_do_wina', name: 'Otwieracz do wina (trybuszon)', category: 'Akcesoria & Narzędzia', url: '/items/otwieracz_do_wina.jpg' },
  { id: 'korkociag_motylkowy', name: 'Korkociąg skrzydełkowy (motylkowy)', category: 'Akcesoria & Narzędzia', url: '/items/korkociag_motylkowy.jpg' },
  { id: 'korkociag_drewniany', name: 'Korkociąg drewniany', category: 'Akcesoria & Narzędzia', url: '/items/korkociag_drewniany.jpg' },
  { id: 'korkociag_kelnerski', name: 'Korkociąg kelnerski', category: 'Akcesoria & Narzędzia', url: '/items/korkociag_kelnerski.jpg' },

  // ——— 💡 Oświetlenie & Lampki ———
  { id: 'lampka_czolowka', name: 'Lampka czołówka (outdoor)', category: 'Oświetlenie & Biwak', url: '/items/lampka_czolowka.jpg' },
  { id: 'lampka_kempingowa', name: 'Lampka kempingowa (namiotowa)', category: 'Oświetlenie & Biwak', url: '/items/lampka_kempingowa.jpg' },
  { id: 'lampka_latarka', name: 'Latarka kieszonkowa', category: 'Oświetlenie & Biwak', url: '/items/lampka_latarka.jpg' },

  // ——— 🩹 Apteczka & Pierwsza pomoc ———
  { id: 'lekarstwa', name: 'Apteczka / leki podręczne', category: 'Apteczka & Zdrowie', url: '/items/lekarstwa.jpg' },
  { id: 'bandaze', name: 'Bandaże medyczne (rolka)', category: 'Apteczka & Zdrowie', url: '/items/bandaze.jpg' },
  { id: 'bandaz_elastyczny', name: 'Bandaż elastyczny z zapinką', category: 'Apteczka & Zdrowie', url: '/items/bandaz_elastyczny.jpg' },
  { id: 'bandaz_kompres', name: 'Kompres gazowy opatrunkowy', category: 'Apteczka & Zdrowie', url: '/items/bandaz_kompres.jpg' },

  // ——— 🧺 Pranie & Ogień & Gospodarcze ———
  { id: 'rozdzielnik_gniazda', name: 'Rozdzielnik / złodziej do gniazdek', category: 'Gospodarcze', url: '/items/rozdzielnik_gniazda.png' },
  { id: 'proszek_pudelko', name: 'Proszek do prania (pudełko z miarką)', category: 'Gospodarcze', url: '/items/proszek_pudelko.jpg' },
  { id: 'proszek_plyn', name: 'Płyn do prania (butelka)', category: 'Gospodarcze', url: '/items/proszek_plyn.jpg' },
  { id: 'zapalniczka_czerwona', name: 'Zapalniczka piezoelektryczna', category: 'Gospodarcze', url: '/items/zapalniczka_czerwona.jpg' },
  { id: 'zapalniczka_metalowa', name: 'Zapalniczka metalowa (benzynowa)', category: 'Gospodarcze', url: '/items/zapalniczka_metalowa.jpg' },

  // ——— 🛌 Śpiwory & Biwak ———
  { id: 'koc_czarny', name: 'Koc czarny (polarowy)', category: 'Biwak & Turystyka', url: '/items/koc_czarny.jpg' },
  { id: 'koc_plazowy', name: 'Koc plażowy / piknikowy (z rączką)', category: 'Biwak & Turystyka', url: '/items/koc_plazowy.jpg' },
  { id: 'koc_pleciony', name: 'Koc pleciony', category: 'Biwak & Turystyka', url: '/items/koc_pleciony.jpg' },
  { id: 'koc_turystyczny', name: 'Koc turystyczny', category: 'Biwak & Turystyka', url: '/items/koc_turystyczny.jpg' },
  { id: 'spiwor_mumia', name: 'Śpiwór trekkingowy (mumia)', category: 'Biwak & Turystyka', url: '/items/spiwor_mumia.jpg' },
  { id: 'spiwor_koldra', name: 'Śpiwór turystyczny (kołdra)', category: 'Biwak & Turystyka', url: '/items/spiwor_koldra.jpg' },
  { id: 'spiwor_kompresyjny', name: 'Śpiwór w worku kompresyjnym', category: 'Biwak & Turystyka', url: '/items/spiwor_kompresyjny.jpg' },

  // ——— 🧢 Czapki & Nakrycia głowy ———
  { id: 'gruba_czapka_zima', name: 'Gruba czapka zimowa z pomponem', category: 'Czapki & Nakrycia głowy', url: '/items/gruba_czapka_zima.jpg' },
  { id: 'czapka_daszek', name: 'Czapka z daszkiem (dynamiczny styl 3/4)', category: 'Czapki & Nakrycia głowy', url: '/items/czapka_daszek.jpg' },
  { id: 'czapka_daszek_v2', name: 'Czapka z daszkiem (wariant 2)', category: 'Czapki & Nakrycia głowy', url: '/items/czapka_daszek_v2.jpg' },
  { id: 'szalik_komin', name: 'Szalik wełniany & Komin polarowy', category: 'Czapki & Nakrycia głowy', url: '/items/szalik_komin.jpg' },
  { id: 'okulary_aga', name: 'Okulary słoneczne prostokątne czarne (Aga)', category: 'Akcesoria & Narzędzia', url: '/items/okulary_aga.jpg' },

  // ——— 🧥 Kurtki & Swetry & Odzież codzienna ———
  { id: 'buty_trekkingowe', name: 'Buty trekkingowe górskie', category: 'Odzież & Przeciwdeszczowe', url: '/items/buty_trekkingowe.jpg' },
  { id: 'buty_zimowe', name: 'Buty zimowe (trapery z nubuku)', category: 'Odzież & Przeciwdeszczowe', url: '/items/buty_zimowe.jpg' },
  { id: 'buty_eleganckie', name: 'Buty eleganckie męskie (oxfordy)', category: 'Odzież & Przeciwdeszczowe', url: '/items/buty_eleganckie.jpg' },
  { id: 'szpilki', name: 'Szpilki eleganckie damskie (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/szpilki.jpg' },
  { id: 'kozaki', name: 'Kozaki skórzane damskie (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kozaki.jpg' },
  { id: 'botki', name: 'Botki skórzane czarne (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/botki.jpg' },
  { id: 'kapcie', name: 'Kapcie domowe z gwiazdką (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kapcie.jpg' },
  { id: 'kapcie_dorosli', name: 'Kapcie domowe wsuwane (dorosłe)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kapcie_dorosli.jpg' },
  { id: 'skarpetki', name: 'Skarpetki bawełniane (codzienne)', category: 'Odzież & Przeciwdeszczowe', url: '/items/skarpetki.jpg' },
  { id: 'skarpety_narciarskie', name: 'Skarpety narciarskie (termiczne)', category: 'Odzież & Przeciwdeszczowe', url: '/items/skarpety_narciarskie.jpg' },
  { id: 'spodnie_dlugie', name: 'Spodnie długie jeansowe (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/spodnie_dlugie.jpg' },
  { id: 'spodnie_krotkie', name: 'Spodenki dresowe krótkie (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/spodnie_krotkie.jpg' },
  { id: 'cieple_spodnie', name: 'Ciepłe spodnie śnieżne (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/cieple_spodnie.jpg' },
  { id: 'pizama_ania', name: 'Piżamka dziecięca w gwiazdki (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/pizama_ania.jpg' },
  { id: 'bluza', name: 'Bluza dresowa z kapturem (hoodie)', category: 'Odzież & Przeciwdeszczowe', url: '/items/bluza.jpg' },
  { id: 'bluza_kaptur_marek', name: 'Bluza z kapturem męska (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/bluza_kaptur_marek.jpg' },
  { id: 'bluza_marek', name: 'Bluza wkładana męska (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/bluza_marek.jpg' },
  { id: 'bluza_aga', name: 'Bluza wkładana damska (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/bluza_aga.jpg' },
  { id: 'bluza_ania', name: 'Bluza wkładana dziecięca (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/bluza_ania.jpg' },
  { id: 'bluza_tymek', name: 'Bluza niemowlęca z misiem (Tymek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/bluza_tymek.jpg' },
  { id: 'sweter', name: 'Sweter ciepły (dzianinowy)', category: 'Odzież & Przeciwdeszczowe', url: '/items/sweter.jpg' },
  { id: 'sweter_marek', name: 'Sweter dzianinowy męski (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/sweter_marek.jpg' },
  { id: 'polar', name: 'Polar turystyczny ze stójką', category: 'Odzież & Przeciwdeszczowe', url: '/items/polar.jpg' },
  { id: 'koszulka_tshirt', name: 'Koszulka bawełniana (T-shirt)', category: 'Odzież & Przeciwdeszczowe', url: '/items/koszulka_tshirt.jpg' },
  { id: 'koszulka_longsleeve', name: 'Koszulka długi rękaw (longsleeve)', category: 'Odzież & Przeciwdeszczowe', url: '/items/koszulka_longsleeve.jpg' },
  { id: 'kurtka_marek', name: 'Kurtka puchowa męska (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kurtka_marek.jpg' },
  { id: 'kurtka_narciarska_marek', name: 'Kurtka narciarska męska (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kurtka_narciarska_marek.jpg' },
  { id: 'kurtka_narciarska_aga', name: 'Kurtka narciarska damska (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kurtka_narciarska_aga.jpg' },
  { id: 'kurtka_narciarska_ania', name: 'Kurtka narciarska dziewczęca (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kurtka_narciarska_ania.jpg' },
  { id: 'kurtka_ania', name: 'Kurtka przeciwdeszczowa dziecięca (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/kurtka_ania.jpg' },
  { id: 'rekawiczki_narciarskie_marek', name: 'Rękawice narciarskie męskie (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/rekawiczki_narciarskie_marek.jpg' },
  { id: 'rekawiczki_narciarskie_ania', name: 'Rękawiczki narciarskie dziecięce (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/rekawiczki_narciarskie_ania.jpg' },
  { id: 'rekawiczki_rowerowe', name: 'Rękawiczki rowerowe (bez palców)', category: 'Odzież & Przeciwdeszczowe', url: '/items/rekawiczki_rowerowe.jpg' },
  { id: 'softshell_koralowy', name: 'Kurtka Softshell (koralowa)', category: 'Odzież & Przeciwdeszczowe', url: '/items/softshell_koralowy.jpg' },
  { id: 'softshell_grafitowy', name: 'Kurtka Softshell męska (grafitowa)', category: 'Odzież & Przeciwdeszczowe', url: '/items/softshell_grafitowy.jpg' },
  { id: 'softshell_turkusowy', name: 'Kurtka Softshell (turkusowa)', category: 'Odzież & Przeciwdeszczowe', url: '/items/softshell_turkusowy.jpg' },
  { id: 'spodnie_dresowe', name: 'Spodnie dresowe', category: 'Odzież & Przeciwdeszczowe', url: '/items/spodnie_dresowe_custom_1798007767915.jpg' },
  { id: 'krawat', name: 'Krawat elegancki', category: 'Odzież & Przeciwdeszczowe', url: '/items/krawat_custom_1798398801785.jpg' },
  { id: 'pasek_do_spodni', name: 'Pasek do spodni', category: 'Odzież & Przeciwdeszczowe', url: '/items/pasek_do_spodni_custom_1798113989366.jpg' },
  { id: 'peleryna_zolta', name: 'Płaszcz przeciwdeszczowy (żółty)', category: 'Odzież & Przeciwdeszczowe', url: '/items/peleryna_zolta.jpg' },
  { id: 'peleryna_oliwkowa', name: 'Peleryna poncho (oliwkowa)', category: 'Odzież & Przeciwdeszczowe', url: '/items/peleryna_oliwkowa.jpg' },
  { id: 'peleryna_przezroczysta', name: 'Peleryna przeciwdeszczowa przezroczysta', category: 'Odzież & Przeciwdeszczowe', url: '/items/peleryna_przezroczysta.jpg' },
  { id: 'koszula_biala', name: 'Koszula biała elegancka (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/koszula_biala.jpg' },
  { id: 'koszula_czarna', name: 'Koszula czarna elegancka (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/koszula_czarna.jpg' },
  { id: 'koszula_kolor', name: 'Koszula kolorowa gładka (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/koszula_kolor.jpg' },
  { id: 'marynarka', name: 'Marynarka elegancka (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/marynarka.jpg' },
  { id: 'plaszcz_marek', name: 'Płaszcz męski (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/plaszcz_marek.jpg' },
  { id: 'garnitur', name: 'Garnitur męski dwuczęściowy (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/garnitur.jpg' },
  { id: 'sukienka_aga', name: 'Sukienka kopertowa mała czarna (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/sukienka_aga.jpg' },
  { id: 'sukienka_ania', name: 'Sukienka dziewczęca błękitna w groszki (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/sukienka_ania.jpg' },
  { id: 'spodniczka_aga', name: 'Spódniczka mini dopasowana czarna (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/spodniczka_aga.jpg' },
  { id: 'spodniczka_ania', name: 'Spódniczka dziecięca miętowa w kratkę (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/spodniczka_ania.jpg' },
  { id: 'biustonosz', name: 'Biustonosz sportowy / komfortowy (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/biustonosz.jpg' },
  { id: 'majtki_marek', name: 'Bokserki męskie (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/majtki_marek.jpg' },
  { id: 'majtki_ania', name: 'Majtki dziecięce w groszki (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/majtki_ania.jpg' },

  // ——— ❄️ Odzież termiczna ———
  { id: 'odziez_termiczna_marek', name: 'Odzież termiczna męska (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/odziez_termiczna_marek.jpg' },
  { id: 'guma_narciarska_marek', name: 'Guma narciarska i spodenki windstopper (Marek)', category: 'Odzież & Przeciwdeszczowe', url: '/items/guma_narciarska_marek.jpg' },
  { id: 'odziez_termiczna_aga', name: 'Odzież termiczna damska (Aga)', category: 'Odzież & Przeciwdeszczowe', url: '/items/odziez_termiczna_aga.jpg' },
  { id: 'odziez_termiczna_ania', name: 'Odzież termiczna dziewczęca (Ania)', category: 'Odzież & Przeciwdeszczowe', url: '/items/odziez_termiczna_ania.jpg' },

  // ——— 🏖️ Ręczniki & Kąpiel ———
  { id: 'recznik_klasyczny', name: 'Ręcznik klasyczny', category: 'Ręczniki & Kąpiel', url: '/items/recznik.jpg' },
  { id: 'recznik_frotte', name: 'Ręcznik kąpielowy frotte (turkusowy)', category: 'Ręczniki & Kąpiel', url: '/items/recznik_frotte.jpg' },
  { id: 'recznik_mikrofibra', name: 'Ręcznik szybkoschnący (mikrofibra)', category: 'Ręczniki & Kąpiel', url: '/items/recznik_mikrofibra.jpg' },
  { id: 'recznik_plazowy', name: 'Ręcznik plażowy w pasy cabana', category: 'Ręczniki & Kąpiel', url: '/items/recznik_plazowy.jpg' },
  { id: 'recznik_kaptur', name: 'Ręcznik z kapturem (ponczo dziecięce)', category: 'Ręczniki & Kąpiel', url: '/items/recznik_kaptur.jpg' },
  { id: 'szlafrok_tygrysek', name: 'Szlafrok pluszowy tygrysek (Ania)', category: 'Ręczniki & Kąpiel', url: '/items/szlafrok_tygrysek.jpg' },

  // ——— 🏊‍♀️ Basen & Woda ———
  { id: 'okularki_plywanie', name: 'Okularki do pływania', category: 'Basen & Pływanie', url: '/items/okularki_plywanie.jpg' },
  { id: 'maska_nurkowanie', name: 'Maska i rurka do nurkowania', category: 'Basen & Pływanie', url: '/items/maska_nurkowanie.png' },
  { id: 'klapki', name: 'Klapki basenowe / Japonki', category: 'Basen & Pływanie', url: '/items/klapki.jpg' },
  { id: 'czepek_rozowy', name: 'Czepek basenowy różowy (Ania)', category: 'Basen & Pływanie', url: '/items/czepek_rozowy.jpg' },
  { id: 'czepek_blekitny', name: 'Czepek basenowy błękitny', category: 'Basen & Pływanie', url: '/items/czepek_blekitny.jpg' },
  { id: 'czepek_sportowy', name: 'Czepek basenowy sportowy (Marek)', category: 'Basen & Pływanie', url: '/items/czepek_sportowy.jpg' },
  { id: 'kapielowki_marek', name: 'Kąpielówki męskie (Marek)', category: 'Basen & Pływanie', url: '/items/kapielowki_marek.jpg' },

  // ——— 🪥 Higiena & Kosmetyczka ———
  { id: 'zel_do_mycia_twarzy', name: 'Żel do mycia twarzy (dermokosmetyk)', category: 'Higiena & Kosmetyczka', url: '/items/zel_do_mycia_twarzy.jpg' },
  { id: 'krem_opalanie', name: 'Krem do opalania (SPF 50)', category: 'Higiena & Kosmetyczka', url: '/items/krem_opalanie.jpg' },
  { id: 'pomadka', name: 'Pomadka ochronna do ust', category: 'Higiena & Kosmetyczka', url: '/items/pomadka.jpg' },
  { id: 'szczoteczki_pasty', name: 'Pasty do zębów', category: 'Higiena & Kosmetyczka', url: '/items/szczoteczki_pasty.jpg' },
  { id: 'szczoteczki_pasty_etui', name: 'Etui podróżne na szczoteczkę i pastę', category: 'Higiena & Kosmetyczka', url: '/items/szczoteczki_pasty_etui.jpg' },
  { id: 'szczoteczki_pasty_kubek', name: 'Kubek ze szczoteczkami i pastą', category: 'Higiena & Kosmetyczka', url: '/items/szczoteczki_pasty_kubek.jpg' },
  { id: 'szczoteczka_elektryczna', name: 'Szczoteczka do zębów elektryczna - dla Aga/Marek', category: 'Higiena & Kosmetyczka', url: '/items/szczoteczka_elektryczna.jpg' },
  { id: 'szczoteczka_dziecieca', name: 'Szczoteczka do zębów elektryczna dziecięca', category: 'Higiena & Kosmetyczka', url: '/items/szczoteczka_dziecieca.jpg' },
  { id: 'grzebien', name: 'Grzebień kieszonkowy (szylkret)', category: 'Higiena & Kosmetyczka', url: '/items/grzebien.jpg' },
  { id: 'szczotka_wlosow', name: 'Szczotka do włosów z poduszką', category: 'Higiena & Kosmetyczka', url: '/items/szczotka_wlosow.jpg' },

  // ——— 🔌 Elektronika & Ładowarki ———
  { id: 'airtag_bagaz', name: 'AirTag do bagażu rejestrowanego', category: 'Elektronika & Kable', url: '/items/airtag_bagaz.png' },
  { id: 'ladowarka_usbc', name: 'Ładowarka USB-C', category: 'Elektronika & Kable', url: '/items/ladowarka_usbc.jpg' },
  { id: 'ladowarka_usbc_gan', name: 'Ładowarka wieloportowa GaN', category: 'Elektronika & Kable', url: '/items/ladowarka_usbc_gan.jpg' },
  { id: 'kabel_usbc', name: 'Kabel USB-C w oplocie', category: 'Elektronika & Kable', url: '/items/kabel_usbc.jpg' },
  { id: 'ladowarka_apple_watch', name: 'Ładowarka Apple Watch', category: 'Elektronika & Kable', url: '/items/ladowarka_apple_watch.jpg' },
  { id: 'zegarek_smartwatch', name: 'Zegarek SmartWatch', category: 'Elektronika & Kable', url: '/items/zegarek_smartwatch_custom_1798113910237.jpg' },
  { id: 'baterie_aa_aaa', name: 'Baterie AA/AAA', category: 'Elektronika & Kable', url: '/items/baterie_aa_aaa.jpg' },
  { id: 'ladowarka_baterii', name: 'Ładowarka do baterii AA/AAA', category: 'Elektronika & Kable', url: '/items/ladowarka_baterii.jpg' },

  // ——— 👶 Niemowlę & Dziecko ———
  { id: 'kocyk_tymek', name: 'Kocyk niemowlęcy ażurowy (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/kocyk_tymek.jpg' },
  { id: 'pajacyk', name: 'Pajacyk niemowlęcy ze stópkami (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/pajacyk.jpg' },
  { id: 'body_tymek', name: 'Body niemowlęce z napkami (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/body_tymek.jpg' },
  { id: 'kombinezon_batman', name: 'Kombinezon jesienny Batman (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/kombinezon_batman.jpg' },
  { id: 'kombinezon_mis', name: 'Kombinezon z uszkami misia (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/kombinezon_mis.jpg' },
  { id: 'kombinezon_pikowany', name: 'Kombinezon pikowany jesienny (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/kombinezon_pikowany.jpg' },
  { id: 'pieluchy', name: 'Pieluchy jednorazowe', category: 'Niemowlę & Dziecko', url: '/items/pieluchy.jpg' },
  { id: 'pielucha_tetra', name: 'Pielucha tetrowa z agrafką', category: 'Niemowlę & Dziecko', url: '/items/pielucha_tetra.jpg' },
  { id: 'smoczek', name: 'Smoczek niemowlęcy z gwiazdką (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/smoczek.jpg' },
  { id: 'butelka_mleka', name: 'Butelka do mleka z zakrętką (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/butelka_mleka.jpg' },
  { id: 'bbox', name: 'Bidon B.box z obciążoną słomką (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/bbox.jpg' },
  { id: 'sliniaczek', name: 'Śliniaczek silikonowy z kieszonką (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/sliniaczek.jpg' },
  { id: 'rozek_niemowlecy', name: 'Rożek niemowlęcy z kokardą (Tymek)', category: 'Niemowlę & Dziecko', url: '/items/rozek_niemowlecy.jpg' },

  // ——— 🎨 Dziecięce & Zabawa ———
  { id: 'blok_rysunkowy', name: 'Blok rysunkowy / kolorowanka (Ania)', category: 'Dziecięce & Zabawa', url: '/items/blok_rysunkowy.jpg' },
  { id: 'kredki', name: 'Kredki w piórniku (Ania)', category: 'Dziecięce & Zabawa', url: '/items/kredki.jpg' },
  { id: 'piornik', name: 'Piórnik szkolny z chmurką (Ania)', category: 'Dziecięce & Zabawa', url: '/items/piornik.jpg' },
  { id: 'loki_toki', name: 'Loki-toki / Walkie-talkie (Ania)', category: 'Dziecięce & Zabawa', url: '/items/loki_toki.jpg' },
  { id: 'pilka_do_usypiania', name: 'Piłka do usypiania', category: 'Niemowlę & Dziecko', url: '/items/pilka_do_usypiania_custom_1798003980929.jpg' },
];
