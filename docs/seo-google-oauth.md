# Google Search Console — OAuth 2.0

Alternatywa dla Service Account. OAuth ma pierwszeństwo, jeżeli istnieje zapisane połączenie. W razie wygaśnięcia tokenu lub błędu szyfrowania nie następuje cichy fallback; po rozłączeniu konta aktywny Service Account ponownie staje się metodą odczytu. Nie jest to logowanie Google do CMS. Dostęp wyłącznie https://www.googleapis.com/auth/webmasters.readonly. Aplikacja odczytuje tylko skonfigurowaną właściwość autoserwisglabcio.pl. Nie modyfikuje ustawień GSC i nie wysyła żądań indeksowania.

## Przygotowanie Google Cloud (bez wdrażania)

1. W projekcie Glabcio SEO Automation włącz Search Console API.
2. Google Auth Platform > Branding, Audience, Data Access: skonfiguruj nazwę aplikacji, kontakt i wymagane domeny. Jeśli konto prywatne, External + Testing; dodaj własny adres Google posiadający dostęp do właściwości jako użytkownika testowego. Zakres: wyłącznie webmasters.readonly. Nie dodawaj Gmail, Drive ani zakresu webmasters (zapis).
3. Clients > Create client > Web application, nazwa Glabcio SEO Center. Authorized redirect URI dokładnie: https://autoserwisglabcio.pl/api/admin/seo/google/callback. Nie potrzeba JavaScript origins dla tej integracji serwerowej.
4. Zachowaj Client ID i Client Secret w bezpiecznym miejscu. Nie publikuj pliku sekretów, nie wysyłaj w czacie. Nie dodawaj płatnego rozliczenia.
5. Przy statusie External/Testing refresh token dla tego zakresu zwykle wygasa po 7 dniach. Przed trwałym użyciem ustal wymagania Google dotyczące publikacji i weryfikacji OAuth. Dokumentacja: https://developers.google.com/identity/protocols/oauth2 i https://developers.google.com/identity/protocols/oauth2/web-server.

## Runtime (dopiero po zatwierdzonym wdrożeniu)

GSC_OAUTH_CLIENT_ID — ID klienta web.
GSC_OAUTH_CLIENT_SECRET — sekret klienta.
GSC_OAUTH_ENCRYPTION_KEY — 64 znaki hex, wygeneruj lokalnie poleceniem openssl rand -hex 32. Trzymaj klucz oddzielnie od backupów danych i zachowaj bezpieczną kopię.
GSC_OAUTH_REDIRECT_URI — dokładnie https://autoserwisglabcio.pl/api/admin/seo/google/callback (domyślny).
GSC_PROPERTY — sc-domain:autoserwisglabcio.pl lub https://autoserwisglabcio.pl/ zależnie od właściwości.

Sekrety tylko runtime Coolify, nigdy VITE_, Git ani logi. SEO_NOINDEX=1 domyślnie blokuje OAuth i odczyty GSC na stagingu. Wyłącznie opisany poniżej kontrolowany test umożliwia ręczny odczyt na dokładnej domenie testowej. Nie kopiuj produkcyjnych sekretów i nie zdejmuj noindex.

Po konfiguracji i preflight w panelu /admin/seo-center > Search Console kliknij Połącz z Google. Wybierz konto z dostępem do właściwości, zaakceptuj tylko odczyt. Po powrocie panel pokaże stan i dane z GSC. Testy offline nie potwierdzają działania konfiguracji Google. Nie wymaga dodawania nowego konta usługi do GSC.

## Bezpieczeństwo i utrzymanie

Authorization code z PKCE S256, jednorazowy state, dowód przeglądarkowy w HttpOnly Secure SameSite=Lax cookie ograniczonym do callbacku, ważność do 10 minut lub końca sesji administratora. Inicjacja i rozłączenie wymagają istniejącej sesji CMS i kontroli źródła żądania. Callback jest jedynym wyjątkiem od wymagania Strict cookie administratora; akceptuje tylko poprawną jednorazową parę state/proof. Restart unieważnia rozpoczęty proces zgody. Callback nie zwraca tokenów do przeglądarki, przekierowuje na stałą lokalną trasę. Wyłącz lub zanonimizuj query string w logach reverse proxy dla callbacku (kod autoryzacji jest w URL). Nie udostępniaj logów z tego endpointu.

Refresh token w DATA_DIR/seo-google-oauth.enc.json (AES-256-GCM, unikatowy IV, klucz oddzielnie, uprawnienia 0600, atomowy zapis). Access token wyłącznie w pamięci, automatyczne odświeżanie na żądanie z blokadą równoległych odświeżeń. Jeden proces na wolumen. Przy zmianie klienta, właściwości lub klucza stary magazyn może nie dać się odszyfrować; najpierw rozłącz konto i cofnij zgodę w Google, zachowaj klucz do odtworzenia backupu. Jeśli klucz utracony, cofnij zgodę na myaccount.google.com/connections, zatrzymaj aplikację, zabezpiecz i usuń wyłącznie plik zaszyfrowanego połączenia, uruchom i połącz od nowa.

Rozłącz konto Google próbuje cofnąć zgodę po stronie Google, usuwa lokalny token i unieważnia cache raportów. Jeśli cofnięcie zgody niepotwierdzone, usuń dostęp ręcznie na koncie Google. Zapisane wcześniej raporty w magazynach SEO nie są kasowane. Przywracanie backupu zawierającego stary token może wymagać ponownej autoryzacji. Nie przechowuj backupu i klucza szyfrowania razem. Nie ma płatnego fallbacku ani dodatkowego API AI.

## Kontrolowany test OAuth na testowy.zarembatech.pl

Przed testem ogranicz dostęp do stagingu do uprawnionych osób (np. VPN lub allowlista), pozostaw osobny wolumen i dane administratora. W tym samym projekcie Google utwórz osobnego klienta Web z dokładnym redirect URI https://testowy.zarembatech.pl/api/admin/seo/google/callback. Jeśli wymagane, dodaj zarembatech.pl do autoryzowanych domen ekranu zgody. Zachowaj status Testing i dodaj własne konto Google jako testera. Ustaw na stagingu GSC_OAUTH_STAGING_TEST=1, GSC_OAUTH_CLIENT_ID i GSC_OAUTH_CLIENT_SECRET z klienta testowego, osobny GSC_OAUTH_ENCRYPTION_KEY (openssl rand -hex 32), GSC_OAUTH_REDIRECT_URI=https://testowy.zarembatech.pl/api/admin/seo/google/callback oraz właściwą GSC_PROPERTY. Pozostaw GSC_SERVICE_ACCOUNT_JSON_B64 puste, SEO_NOINDEX=1, AI_SEO_RUN=0, INDEXNOW_ENABLED=0, SEO_MONITOR_ENABLED=0 i brak klucza Google Places. Uruchom preflight staging. Flaga testowa nie włącza produkcyjnego OAuth; na produkcji musi być wyłączona. Szyfrowanie danych testowych używa oddzielnego kontekstu AAD. Klient i klucz testowy nie mogą być używane na produkcji.

Połącz z Google w zakładce Search Console, sprawdź raport 28 dni, wykonaj redeploy stagingu, odczytaj raport ponownie i rozłącz konto. Potwierdź komunikat o cofnięciu zgody, w razie potrzeby usuń dostęp w ustawieniach konta Google. Wyłącz GSC_OAUTH_STAGING_TEST i usuń testowe sekrety po zakończeniu. Raporty automatyzacji i analiz na stagingu nadal nie pobierają GSC. Testy CI korzystają wyłącznie z fikcyjnych danych i nie wysyłają rzeczywistych żądań Google. Ręczne odczyty z realnego GSC udostępniają prywatne statystyki administratorom stagingu, dlatego ograniczenie dostępu jest wymagane.
