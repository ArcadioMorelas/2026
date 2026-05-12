# AAPS SMS Tool — PRD

## Cel
Mobilna aplikacja (Expo / React Native) działająca jak **SMS Communicator z AndroidAPS** — wysyłanie komend SMS (bolus, carbs, loop, status) do telefonu z AAPS i odbieranie SMS-ów potwierdzających.

## Stack
- **Frontend**: Expo SDK 54, expo-router (tabs), expo-sms, AsyncStorage, @expo/vector-icons
- **Backend**: FastAPI + MongoDB (motor)
- **Architektura**: 4 zakładki — SMS / Kontakty / Komendy / Historia

## Funkcje
1. **Zakładka SMS** — wybór odbiorcy z listy chipów (lub ręczny numer), siatka szybkich komend (BOLUS 1.0, BOLUS 2.0, CARBS 30, CARBS 60, PUMP STATUS, LOOP STATUS, LOOP SUSPEND 30, LOOP RESUME, TARGETS, BG), edytowalna treść, podgląd odbiorcy, przycisk **Wyślij SMS** otwierający natywne okno SMS Androida z prefilled numerem i treścią.
2. **Kontakty** — CRUD numerów telefonu z flagą „domyślny" (unikalna). Domyślny kontakt jest auto-wybierany na ekranie SMS.
3. **Komendy** — CRUD szablonów (autoseed 10 standardowych komend AAPS przy pierwszym uruchomieniu).
4. **Historia** — log wysłanych SMS-ów (status: sent / cancelled / failed / unknown / unavailable), pull-to-refresh, wyczyść wszystko.

## Backend API (`/api`)
- `/contacts` GET / POST / PUT `{id}` / DELETE `{id}`
- `/templates` GET (auto-seed) / POST / DELETE `{id}`
- `/sms-log` GET / POST / DELETE

## Uprawnienia Android
`SEND_SMS`, `READ_SMS`, `RECEIVE_SMS` (w `app.json`)

## Ograniczenia
- **Expo Go**: `expo-sms` otwiera natywne okno Wiadomości — wymagane jedno tapnięcie „Wyślij". To standardowe i bezpieczne podejście Expo.
- **Pełnia automatyzacja (bez tapnięcia)**: po opublikowaniu APK przez przycisk **Publish** w Emergent można zbudować dev/standalone build z natywnym modułem `react-native-sms-android` lub własnym; uprawnienia `SEND_SMS` są już zadeklarowane.
- **Emulator/web**: `SMS.isAvailableAsync()` zwraca false — testować na fizycznym Androidzie.

## Smart enhancement
Wbudowany **bolus tool z szablonami AAPS** — użytkownik nie wpisuje komend ręcznie, tylko klika gotowy preset (eliminuje literówki w komendach krytycznych dla pacjenta).
