# SEO Foundation 1.0 — bezpieczne wdrożenie

Zmiany nie wymagają migracji danych, nowych zależności npm ani zmiany wyglądu.

## Przed wdrożeniem

- Zapisz SHA aktualnego wdrożenia produkcyjnego w Coolify i wykonaj kopię całego trwałego katalogu DATA_DIR (w tym uploads).
- Uruchom osobną instancję testową z tej gałęzi, oddzielnym wolumenem, odrębnymi hasłami i SEO_NOINDEX=1. Ogranicz dostęp do testowej domeny (np. uwierzytelnieniem); noindex nie jest zabezpieczeniem dostępu.
- Nie podłączaj środowiska testowego do produkcyjnego wolumenu ani nie uruchamiaj testowych zapisów do zewnętrznych usług.
- Uruchom npm ci --ignore-scripts, npm run build, npm test oraz node --test scripts/seo-smoke.test.mjs. Test HTTP używa osobnego katalogu tymczasowego i nie zapisuje danych produkcyjnych.
- Sprawdź ręcznie stronę główną, usługi, ECU/TCU, partnerów, realizacje, strony prawne, logowanie i edycję CMS, asystenta oraz MotoWarsztat.
- Upewnij się, że działają prawdziwe adresy plików statycznych i stary adres /nowa-strona przekierowuje na /.
- Przed produkcyjnym wdrożeniem zweryfikuj ustawienie robots w /admin/seo. Jeśli strona główna ma być indeksowana, wybierz Produkcyjna — index, follow i zapisz. Istniejący wolumen nie jest automatycznie nadpisywany.
- Na produkcji SEO_NOINDEX musi być nieustawione lub 0. Zmierz stan wyjściowy w Search Console, po wdrożeniu sprawdź renderowanie i indeksację oraz ponownie prześlij sitemapę.

## Rollback

W razie regresji wdroż ponownie poprzedni zapisany commit/obraz Coolify. Nie usuwaj wolumenu CMS. Przywracaj dane z kopii tylko jeśli są uszkodzone i po sprawdzeniu, czy nie utracisz nowszych zmian.

## Zakres dalszych prac

Osobne zadania: pełny build i testy przeglądarkowe, synchronizacja metadanych przy nawigacji SPA, metadane ECU/TCU zgodne z CMS, przegląd Schema.org oraz danych publikowanych przez llms.txt, panel marketingowy i prerendering. Nie wprowadzamy tych zmian w pierwszej poprawce.

## SEO & Marketing Center 1.0

Nowa strona administracyjna: /admin/seo-center. Dotychczasowy /admin/seo pozostaje edytorem CMS. Endpoint GET /api/admin/seo/audit wymaga aktywnej sesji i jest tylko do odczytu. Nie wykonuje połączeń z usługami zewnętrznymi. Raport pokazuje konfigurację SEO serwera, sitemap, liczniki CMS i kompletność danych kontaktowych, a nie rzeczywiste pozycje, zewnętrzne odpowiedzi HTTP ani stan indeksu. Frazy startowe oraz linki do narzędzi wymagają ręcznej obsługi. Przed produkcją sprawdź panel na stagingu jako administrator i bez logowania, także w widoku mobilnym. Nie wymaga nowych zmiennych środowiskowych ani migracji danych.

## Local SEO & AI Visibility — tracker

W zakładce Local SEO i AI dostępne są frazy, ręczne obserwacje pozycji (Google organic, Google Maps, Bing) oraz wzmianek w odpowiedziach ChatGPT, Gemini, Perplexity, Copilot i Claude. Obserwacja zawiera datę, kontekst lokalizacji i notatkę. Plan marketingowy zawiera zadania z opcjonalnymi terminami i statusem. Nie ma automatycznego scrapowania, pomiaru pozycji ani powiadomień. Początkowa lista fraz i zadań jest propozycją, historia jest pusta.

Dane są zapisywane atomowo w osobnym pliku DATA_DIR/seo-marketing.json, tworzonym przy pierwszym zapisie. Włącz plik do kopii całego DATA_DIR; nie dodawaj go do publicznych zasobów ani repozytorium. Zapis zakłada jedną instancję serwera z tym wolumenem, bez równoległych replik. API GET/POST /api/admin/seo/marketing wymaga sesji administratora, waliduje akcje i ogranicza wielkość żądania. Testy korzystają z odrębnych danych tymczasowych. Przed scaleniem sprawdź ręcznie formularze i historię po ponownym zalogowaniu na stagingu.

## Google Search Console — konfiguracja produkcyjna

1. W Google Cloud Console (https://console.cloud.google.com/) wybierz lub utwórz projekt i włącz **Google Search Console API**.
2. W IAM & Admin > Service Accounts utwórz dedykowane konto usługi. Nie nadawaj mu zbędnych ról projektowych. Utwórz klucz JSON, jeśli polityka organizacji na to pozwala, i przechowuj go bezpiecznie.
3. W https://search.google.com/search-console/ wybierz zweryfikowaną właściwość domenową autoserwisglabcio.pl albo dokładny prefiks https://autoserwisglabcio.pl/. W Ustawienia > Użytkownicy i uprawnienia dodaj adres e-mail konta usługi z minimalnym dostępem umożliwiającym odczyt raportów wydajności. Nie nadawaj własności. Jeżeli ograniczony dostęp nie wystarcza, zweryfikuj wymagania API przed zmianą uprawnień.
4. W lokalnym, zaufanym terminalu Linux przygotuj jednoliniową wartość poleceniem `base64 -w0 /bezpieczna/sciezka/klucz.json`. Base64 nie szyfruje klucza. Nie wklejaj wyniku do czatu, logów ani repozytorium.
5. W Coolify ustaw jako sekret runtime `GSC_SERVICE_ACCOUNT_JSON_B64` (wartość z kroku 4) i `GSC_PROPERTY=sc-domain:autoserwisglabcio.pl` lub `GSC_PROPERTY=https://autoserwisglabcio.pl/` zgodnie z przyznanym dostępem. Nie stosuj prefiksu VITE_. Nie udostępniaj sekretu podczas builda. Po bezpiecznym wdrożeniu i restarcie sprawdź /admin/seo-center > Search Console.
6. Klucz można odwołać w Google Cloud. Po rotacji zaktualizuj sekret i zrestartuj instancję. Bez sekretu panel działa w trybie nieskonfigurowanym; SEO_NOINDEX=1 wyłącza połączenie na stagingu.

Raporty korzystają z zakresu OAuth webmasters.readonly, czterech zapytań Search Analytics (zbiorcze, dzienne, zapytania, podstrony), zakresów 7/28/90 dni, danych finalnych do dnia sprzed 3 dni według Pacific Time. Raporty są buforowane w RAM przez 15 minut na okres, a równoległe żądania są współdzielone. Nie ma harmonogramu ani kosztownych usług dodatkowych. Obowiązują limity Google API. Tabele zawierają maksymalnie 50 najważniejszych wierszy każda, nie pełną listę wyszukiwań. Średnia pozycja to metryka Search Console, nie pozycja Google Maps. Testy używają klucza generowanego w pamięci i fikcyjnego transportu HTTP, nie rzeczywistego konta Google.

Dokumentacja: https://developers.google.com/webmaster-tools/v1/searchanalytics/query oraz https://developers.google.com/identity/protocols/oauth2/service-account

## Podstrony usługowe SEO

W panelu /admin/seo-center > Podstrony SEO dostępny jest edytor z siedmioma początkowymi szkicami. Uzupełnij tytuł, meta title, opis, wstęp, treść, opcjonalne FAQ, zdjęcie z istniejących zasobów /uploads/ i powiązane realizacje. Przed publikacją potwierdź faktyczny zakres usług i treść z warsztatem. Adres /uslugi/{slug} jest ustalany przy tworzeniu i pozostaje stały. Zmiana statusu na szkic usuwa adres z dynamicznej sitemap oraz publicznego API i zwraca HTTP 404. Cache sitemap może opóźniać odświeżenie do 5 min. Szkice nie są publikowane w llms.txt. Publiczne strony dostają treść HTML już z serwera, meta, canonical i Service JSON-LD; React renderuje właściwy interfejs. To nie jest pełne SSR całej witryny. Sekcja specjalizacji na /uslugi pojawia się dopiero po publikacji co najmniej jednej strony.

Dane zapisują się atomowo w DATA_DIR/seo-landing-pages.json, na jednej instancji aplikacji. Kopiuj ten plik wraz z całym DATA_DIR. Publikacja i zmiana statusu wymagają sesji administratora; równoległa edycja tego samego wpisu jest kontrolowana przez updatedAt. Zdjęcia wybierane są przez podanie lokalnego adresu istniejącego pliku (bez nowego uploadu w tym edytorze). W stagingu sprawdź edycję i publikację testowej treści, istniejące usługi, FAQ i realizacje, wygląd mobilny, HTML bez JS oraz wycofanie publikacji. SEO_NOINDEX=1 nadal obowiązuje. Nie publikuj szkiców bez merytorycznej weryfikacji.

## AI Automation Center — Gemini, 04:00 Europe/Warsaw

Panel /admin/seo-center > AI Automation. Domyślna konfiguracja: włączony harmonogram, 1 próba dziennie (także ręczna), wyłącznie szkice. Scheduler sprawdza czas polski co minutę, po 04:00 nadrabia zadanie pominięte przez restart tego samego dnia. Próba zapisywana przed wywołaniem API, bez automatycznych ponowień, również po błędzie, limicie lub restarcie. Jedna instancja aplikacji i trwały DATA_DIR są wymagane. Wstrzymanie blokuje nowe próby, nie anuluje rozpoczętej. Maksymalnie 14 oczekujących szkiców, 365 zapisanych szkiców. Pula 16 tematów startowych i dodatkowe tematy zatwierdzane przez administratora. Po wyczerpaniu tematów agent czeka na nowe.

### Bez płatnego API
- Utwórz osobny projekt Gemini w https://aistudio.google.com/ bez powiązania z płatnym kontem Cloud Billing. Zweryfikuj status Free Tier i dostępność modelu gemini-3.1-flash-lite w aktualnym cenniku https://ai.google.dev/gemini-api/docs/pricing. Nie włączaj rozliczeń. Limity mogą się zmieniać.
- Dopiero po weryfikacji ustaw w Coolify runtime (nie build, nie VITE_): AI_SEO_GEMINI_KEY (sekret z tego projektu), AI_SEO_FREE_TIER_CONFIRMED=1, AI_SEO_RUN=1. Bez tych wartości nie ma wywołań. Flaga jest potwierdzeniem operatora, kod nie sprawdza zdalnie planu rozliczeniowego. Jeśli status projektu się zmieni, wyłącz AI_SEO_RUN i usuń klucz. Nie ma płatnego fallbacku, wyszukiwania z groundingiem ani generowania grafik.
- SEO_NOINDEX=1 domyślnie blokuje połączenie z Gemini na stagingu; jedyny wyjątek to opisany niżej ręczny test. Testy offline nie wymagają klucza. Test rzeczywisty wymaga świadomie skonfigurowanego projektu Free Tier i osobnego, zabezpieczonego środowiska; nie uruchamiaj go na produkcji przed backupem i testami.

Agent wybiera temat na podstawie dopasowania słów kluczowych do zapytań GSC (jeżeli skonfigurowane) oraz kolejki. Surowe frazy GSC pozostają lokalne. Do modelu trafia temat, publiczna nazwa warsztatu i dopuszczone publiczne ścieżki; nie podawaj danych klientów w tematach. Model tworzy tekst, metadane, FAQ, propozycje linków, szkice Facebook i Google oraz listę informacji do sprawdzenia. Porównanie słownictwa z wcześniejszymi szkicami jest heurystyką, nie pełnym audytem duplikatów witryny. Raport lokalny zapisuje liczniki audytu i dostępne zapytania GSC; nie mierzy zewnętrznych odpowiedzi HTTP. Bez GSC wybór z kolejki nadal działa. Nie ma automatycznej publikacji ani wysyłania postów. Status sprawdzony oznacza jedynie akceptację wewnętrzną. Publiczny Knowledge Center i przekazanie do publikacji są osobnym etapem. Nie traktuj tekstu AI jako zweryfikowanej porady technicznej.

Dane: DATA_DIR/seo-ai-automation.json, prywatny plik z atomowym zapisem, zawiera historię prób i szkice. Uwzględnij w backupie, nie commituj. API tylko dla administratora. Nie zmieniono istniejących danych CMS. Przed wdrożeniem sprawdź panel ręcznie, blokadę staging, autoryzację, restart i kopię danych.

## Gl@bcio Knowledge Center

Nowa zakładka /admin/seo-center > Baza wiedzy. W AI Automation oznacz poprawiony szkic jako sprawdzony, następnie w Bazie wiedzy importuj go jako szkic (jeden import na ID źródłowe). Możesz również utworzyć artykuł ręcznie. Uzupełnij rzeczywistego autora/redakcję, kategorię, tagi, treść, metadane, opcjonalne FAQ, linki do istniejących usług i realizacji oraz zdjęcie z /uploads/ z opisem alternatywnym. Nagłówki H2 zapisuj jako linie zaczynające się od ##. Publikacja wymaga osobnego potwierdzenia poprawności technicznej. Opcjonalny termin jest interpretowany według lokalnej strefy przeglądarki i zapisywany w UTC. Do terminu artykuł jest prywatny. Brak osobnego workera publikacji: serwer oblicza widoczność na podstawie czasu żądania. Wycofanie do szkicu usuwa artykuł z publicznego API i sitemap oraz zwraca HTTP 404. Cache sitemap do 5 min.

Publiczne /poradniki i /poradniki/{slug} otrzymują HTML z serwera, metadane, canonical i Article JSON-LD dla artykułów. Pusta lista jest noindex i poza sitemap, a link z /uslugi pojawia się po pierwszej publikacji. Szkice, identyfikatory źródłowe i raporty AI nie są ujawniane. Publiczne API nie zawiera treści szkiców. Nie zmieniono głównej nawigacji. IndexNow i pełny SSR to odrębne zadania. Nie uruchomiono publikacji ani płatnego API.

Dane: DATA_DIR/seo-knowledge.json, atomowy zapis dla jednej instancji; uwzględnij plik w kopii całego DATA_DIR. Na stagingu sprawdź edytor, ręczną publikację, import sprawdzonego szkicu, termin przyszły, wycofanie i widok mobilny. SEO_NOINDEX=1 nadal blokuje indeksowanie testowej instancji. Przed produkcją obowiązują kopia danych, ręczne testy i weryfikacja zmian w Coolify.

## IndexNow + SEO Health Monitor

Nowa zakładka /admin/seo-center > Indeksacja i Health. IndexNow domyślnie wyłączony. Dopiero po zatwierdzonym wdrożeniu ustaw INDEXNOW_ENABLED=1 oraz INDEXNOW_KEY (np. 32 losowe znaki hex z `openssl rand -hex 16`) jako zmienne runtime. Zweryfikuj publiczny plik https://autoserwisglabcio.pl/<klucz>.txt, generowany przez serwer. To klucz weryfikacyjny publicznego pliku, nie klucz Gemini. SEO_NOINDEX=1 blokuje zarówno wysyłkę, jak i endpoint klucza. Automatyczny skan co 5 minut ustala stan początkowy bez wysyłania, a potem wykrywa zmiany SHA-256 monitorowanych stron CMS, opublikowanych usług i poradników oraz realizacji. Jednorazowe zgłoszenie początkowe jest dostępne w panelu. Nowe, zmienione i wycofane adresy są kolejkowane (maks. 3000), paczki do 100 URL. HTTP 200/202 oznacza odebranie zgłoszenia, nie potwierdzenie indeksacji. Przerwa 15 min po sukcesie, 1 h po błędzie, 24 h po HTTP 429; termin kolejnej próby utrwalany przed żądaniem. Szkice i przyszłe publikacje nie trafiają do kolejki przed publikacją. Nie wysyłamy zgłoszeń Google Indexing API. Dokumentacja: https://www.indexnow.org/pl_pl/documentation.

SEO Health Monitor jest dostępny ręcznie także bez integracji zewnętrznych. SEO_MONITOR_ENABLED=1 włącza automatyczny raport co 7 dni od ostatniej próby, sprawdzanie terminu co godzinę. Maks. 60 adresów HTTP lokalnego serwera na raport, 5 jednoczesnych zapytań, timeout 3 s, bez podążania za przekierowaniami i bez zewnętrznego crawl. Audyt zawiera problemy metadanych, nieaktualne linki z CMS, sugestie linkowania oparte na wspólnych słowach i szanse GSC (28 dni, >=50 wyświetleń, CTR <3%, pozycja <=20). Raport nie jest audytem pełnej przeglądarkowej witryny ani publicznego proxy, nie modyfikuje treści i nie wysyła maili. Historia 12 raportów. Na stagingu GSC jest pomijany. Publiczny llms.txt/ai-knowledge.txt uzupełniono o tytuły, opisy i adresy opublikowanych usług i poradników, nie szkice ani raporty.

Nowe pliki trwałe: DATA_DIR/seo-indexnow.json oraz DATA_DIR/seo-health.json. Wymagana jedna instancja z trwałym wolumenem, kopia przed aktualizacją. Testy wykorzystują symulowane odpowiedzi IndexNow i GSC oraz lokalny serwer HTTP. Przed produkcją ręcznie zweryfikuj panel, publiczną dostępność klucza, poprawność domeny, dane CMS i warunki uruchomienia integracji. Nie włączaj IndexNow na testowej domenie.

## Content Optimizer i Automation Overview

Zakładka /admin/seo-center > Content Optimizer. Ręczna analiza maks. 300 publicznych stron, 15-minutowa przerwa między próbami, 12 raportów i do 500 zaobserwowanych zmian metadanych. Dane w DATA_DIR/seo-content-optimizer.json. Analiza porównuje słownictwo tytułów (Jaccard) oraz trójki słów w dostępnej treści CMS usług, poradników i realizacji. Progi 80% tytułu / 55% treści są heurystykami; brak tekstu nie jest dowodem braku duplikatu. Nie ma pełnego crawl HTML ani wywołań Gemini. Search Console pobiera dodatkowo maks. 1000 par query–page z ostatnich 28 dni (finalne dane, cache 15 min). Fraza z >=10 wyświetleniami na co najmniej dwóch znanych adresach jest sygnałem do weryfikacji intencji, nie dowodem kanibalizacji. Braki tematyczne są sugerowane na podstawie do 50 zapytań GSC i słownictwa dostępnych treści. Na stagingu brak połączenia GSC.

Historia rejestruje metadane obserwowane podczas kolejnych analiz, nie wszystkie edycje ani dokładny czas ich wykonania. Porównanie przed/po wymaga zachowanych rozłącznych okien 28 dni przed i po dacie wykrycia zmiany oraz obecności strony w raportach top 50. Nie pozwala przypisać zmian wyników wyłącznie edycji metadanych. Wykonuj analizę regularnie i po zmianach. Dashboard pokazuje lokalny stan konfiguracji AI, bazy wiedzy, IndexNow, Health Monitor i GSC; nie potwierdza działającego połączenia z zewnętrznymi usługami. Brak automatycznej zmiany treści i dodatkowego API AI. Przed produkcją obowiązują backup trwałego DATA_DIR oraz ręczne testy przeglądarkowe.

## Technical SEO & Performance — publiczny HTML

Serwer generuje podstawową, widoczną wersję HTML w obrębie #root dla /, /uslugi, /ecu-tcu, /realizacje i szczegółów realizacji, z aktualnych publicznych pól CMS. Opublikowane podstrony usług i poradniki nadal mają własny HTML. React zastępuje ten uproszczony widok pełnym interfejsem; nie jest to pełne SSR/hydration całej aplikacji. Bez JS działają zwykłe odnośniki i telefon, nie interaktywne widgety. Celowo nie emitujemy w fallbacku opinii zastępczych ani rezerwacji online (obecny interfejs telefoniczny pozostaje bez zmian). Nie zmieniono istniejącego layoutu React, MotoWarsztatu, Google Tag Manager ani Cookie Consent.

Dane strukturalne: AutoRepair z identyfikatorem #workshop, danymi kontaktowymi i adresem z CMS, godzinami otwarcia tylko przy poprawnym formacie, OfferCatalog z usługami; Service dla ECU/TCU; BreadcrumbList na publicznych trasach. Nie dodajemy niezweryfikowanych ocen ani recenzji do JSON-LD. Metadane ECU/TCU na serwerze pochodzą z CMS. Dla lokalnych zdjęć /uploads/ wybranych treści ustawiany jest og:image i twitter:image; przy własnym zdjęciu nie deklarujemy domyślnych wymiarów. SEO_NOINDEX=1 przekazuje znacznik HTML, który chroni robots przed nadpisaniem przez efekty React na stronie głównej i ECU/TCU.

Wydajność: lazy import modułów admin, priorytet high dla głównych zdjęć hero, lazy loading i async decoding zdjęć poniżej hero na stronie głównej i ECU/TCU. Wersjonowane pliki Vite /assets/*-hash.ext mają Cache-Control: public, max-age=31536000, immutable. HTML pozostaje no-cache, niezmieniono cache dynamicznych API i uploadów. To optymalizacje techniczne, nie pomiar LCP/INP/CLS. Na stagingu zweryfikuj pierwsze renderowanie (czy nie występuje uciążliwa zmiana układu), wszystkie publiczne i administracyjne trasy, obrazy, telefon, formularze i modale, consent i widget asystenta. Porównaj PageSpeed Insights/Lighthouse na tej samej konfiguracji przed i po. Nie włączaj indeksowania stagingu. Testy HTTP sprawdzają surowy HTML, escaping, schema, cache i noindex, nie zachowanie interakcji w przeglądarce.


## Kontrolowany test Gemini na testowy.zarembatech.pl

Wymagania: osobny trwały wolumen, ograniczony dostęp do stagingu, działający OAuth testowy i raport Search Console za 28 dni. W Google AI Studio utwórz osobny projekt Gemini z aktywnym Free Tier, bez płatnego rozliczenia i bez kredytów prepaid. Sprawdź dostępność gemini-3.1-flash-lite dla swojego projektu; kod nie weryfikuje zdalnie taryfy. Jeśli Free Tier niedostępny, nie aktywuj płatności. Ustaw runtime AI_SEO_STAGING_TEST=1, AI_SEO_RUN=0, AI_SEO_FREE_TIER_CONFIRMED=1, AI_SEO_GEMINI_KEY (osobny klucz testowy). Pozostaw SEO_NOINDEX=1, GSC_OAUTH_STAGING_TEST=1, INDEXNOW_ENABLED=0, SEO_MONITOR_ENABLED=0, bez Service Account i Google Places API. Wykonaj preflight staging. Przycisk Generuj teraz wymaga sesji administratora i dokładnego hosta testowego. Harmonogram nie uruchamia się na stagingu, nawet po redeployu. Limit jednej próby dziennie obejmuje błędy i brak dopasowania GSC. W trybie testowym brak rzeczywistego raportu GSC lub brak dopasowania do kolejki powoduje zakończenie bez wywołania Gemini; nie ma losowego tematu zastępczego. Dopasowanie tematów do fraz jest heurystyką według wyświetleń, nie prognozą rankingu. Do modelu wysyłany jest temat i publiczne ścieżki, nie surowe frazy ani statystyki. Nie wprowadzaj danych klientów do tematów. Szkic pozostaje prywatny. Po sprawdzeniu wyłącz AI_SEO_STAGING_TEST, usuń testowy klucz i ustaw AI_SEO_FREE_TIER_CONFIRMED=0. Na produkcji AI_SEO_STAGING_TEST musi być wyłączony. Nie kopiuj plików stagingu do produkcji. Brak płatnego fallbacku i automatycznego publikowania. Testy CI są offline.
