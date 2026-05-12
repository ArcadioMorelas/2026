# AAPS Bolus SMS — PRD

## Cel
Mobilna aplikacja Expo do bezpiecznej, autoryzowanej kodem TOTP wysyłki komendy bolusa SMS-em do AAPS SMS Communicator. Cała kryptografia lokalnie na urządzeniu, klucz nigdy nie opuszcza telefonu.

## Stack
- Expo SDK 54 + expo-router (2 zakładki)
- `expo-sms` — natywne okno wysyłki SMS (Google Play compliant)
- `expo-secure-store` — Keychain/Keystore na klucz Base32 (web fallback: localStorage)
- `crypto-js` — HMAC-SHA1 dla RFC 6238
- Brak backendu — kryptografia 100% client-side

## Ekrany

### 1) Bolus (główny)
- Licznik bolusa **0.1 – 3.0 U** krok **0.1** z przyciskami **+/–**
- Quick-chipy: **0.5 / 1.0 / 1.5 / 2.0 / 2.5 / 3.0**
- **Live podgląd kodu TOTP** (6 cyfr, RFC 6238, krok 30s) z odlicznikiem sekund i paskiem postępu (zmienia kolor na czerwony przy ≤5s)
- **Podgląd treści SMS**: `BOLUS <wartość> <OTP>3030` (suffix `3030` doklejony bez spacji)
- Domyślny odbiorca **+48782387285** (zmienialny w Ustawieniach)
- Wielki przycisk **WYŚLIJ SMS** → otwiera natywny komunikator z gotową treścią; użytkownik zatwierdza jednym tapnięciem

### 2) Ustawienia
- Pole wpisania klucza **Base32** z toggle widoczności (oko)
- **Live walidacja**: dozwolone A-Z + 2-7, min 16 znaków; czytelny komunikat błędu
- **Live podgląd OTP** generowanego z wpisywanego klucza
- Zapis/usunięcie klucza (Keychain/Keystore via `expo-secure-store`)
- Edycja numeru odbiorcy + „Przywróć domyślny"
- Status na dole: czy klucz zapisany, aktualny numer
- Info-boxy o bezpieczeństwie i formacie SMS

## Format wysyłki (zgodny z AAPS SMS Communicator)
```
BOLUS <wartość> <OTP>3030
```
Przykład: `BOLUS 1.5 4827593030`

## Bezpieczeństwo
- Klucz Base32 przechowywany w `expo-secure-store` z poziomem `AFTER_FIRST_UNLOCK` (iOS Keychain / Android Keystore)
- Walidacja Base32 zgodna z RFC 4648 (alfabet A-Z + 2-7)
- TOTP zweryfikowany 3/3 wektorami testowymi z RFC 6238: T=59→287082, T=1111111109→081804, T=1234567890→005924
- Brak transmisji klucza poza urządzenie

## Compliance Google Play
`expo-sms` korzysta ze standardowego Intent.ACTION_SENDTO — nie wymaga uprawnienia `SEND_SMS`, użytkownik zawsze widzi i zatwierdza wysyłkę.

## Ograniczenia
- Funkcja SMS aktywna tylko na fizycznym Androidzie/iOS z kartą SIM (web/emulator: brak `SMS.isAvailableAsync`)
- Brak backendu — historia/log SMS-ów nie jest zapisywana
