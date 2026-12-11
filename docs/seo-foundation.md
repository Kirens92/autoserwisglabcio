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
