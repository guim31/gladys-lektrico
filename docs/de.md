# Lektrico

Verbinde deine **Lektrico**-Ladestationen (1P7K, 3P22K) und Energiezähler (EM, 3EM) mit Gladys,
über ihre lokale API: keine Cloud, kein Konto.

> **Ohne die Hardware entwickelt: Rückmeldungen willkommen.** Die Integration folgt der lokalen
> API so, wie die offizielle Bibliothek `lektricowifi` und die Home-Assistant-Integration sie
> nutzen, und wird gegen ein simuliertes Gerät getestet. Erzähl uns im Gladys-Forum, wie sie sich
> mit deinem Gerät verhält.

## Was du bekommst

Für jede Ladestation:

- Zustand des Anschlusses und Ladezustand (lädt, Auto angesteckt, pausiert…);
- Auto angesteckt, Ladeleistung, Strom und Spannung (pro Phase bei einer 3P22K);
- Energie der laufenden Sitzung und Gesamtenergie der Ladestation (Gladys berechnet daraus den
  Verbrauch);
- Stromgrenze, Sperre, interne Temperatur, was den Strom begrenzt, aktive Fehler;
- online oder nicht.

Für jeden Energiezähler: Gesamtleistung, Leistung pro Phase (3EM), Strom und Spannung. Ein Zähler
am Netzanschluss sieht die Einspeisung von Solarmodulen als negative Leistung.

## Voraussetzungen

- Gladys 5.2.0 oder neuer.
- Eine Lektrico-Ladestation oder ein Energiezähler im selben lokalen Netzwerk wie Gladys, mit einer
  **festen IP-Adresse** (DHCP-Reservierung im Router).

## Konfiguration

1. Installiere die Integration: **Integrationen → Von GitHub installieren**, Adresse
   `https://github.com/guim31/gladys-lektrico`.
2. Trage unter **IP-Adressen der Geräte** die Adresse jeder Ladestation und jedes Zählers ein,
   durch Kommas getrennt.
3. Wähle das **Aktualisierungsintervall** (standardmäßig 30 Sekunden). Eine Ladestation beantwortet
   vier Anfragen pro Lesung: Geh nicht unter das, was dein Netzwerk bequem schafft.
4. Schalte **Ladebefehle erlauben** nur ein, wenn du das Laden aus Gladys steuern willst (siehe
   unten).
5. Wähle die **Sprache der Funktionsnamen**: Die Namen werden beim Hinzufügen eines Geräts
   festgelegt.
6. Öffne den Tab **Erkennung** und füge deine Geräte hinzu.

Die Taste **Verbindung testen** zeigt für jede Adresse das Modell und die Seriennummer, die
antworten.

## Ladebefehle

Diese Befehle sind **standardmäßig aus**, denn ein Befehl, eine Szene oder ein Sprachassistent kann das Laden
eines Autos beenden, das du am nächsten Morgen brauchst. Sobald **Ladebefehle erlauben** an ist:

- der Schalter **Laden** startet (`charge.start`) oder stoppt (`charge.stop`) das Laden; Starten
  gibt auch eine Ladestation frei, die auf eine RFID-Karte wartet;
- die **Stromgrenze** setzt den dynamischen Strom, 0 (Pause) oder 6 bis 32 A; sie wird nicht in der
  Ladestation gespeichert und kann vom Lastmanagement eines Lektrico-Zählers ersetzt werden;
- **Ladestation gesperrt** sperrt oder entsperrt die Ladestation.

Solange die Befehle aus sind, bleiben diese Funktionen sichtbar, aber jeder Befehl wird mit einer
Meldung abgelehnt.

## Szenen

Auslöser:

- **Lektrico: Auto angesteckt**: Gerade wurde ein Auto angesteckt. Variable: der Name der
  Ladestation.
- **Lektrico: Laden beendet**: Das Auto zieht von selbst keinen Strom mehr (voll, oder sein eigenes
  Limit). Eine Pause über die App, Gladys oder den Zeitplan zählt nicht. Variablen: geladene
  Energie in kWh, Name der Ladestation.

Aktion **Lektrico-Ladebefehl**: Laden starten oder stoppen, oder sofort laden trotz des in der
Lektrico-App eingestellten Zeitplans. Die Aktion braucht **Ladebefehle erlauben**. Stromgrenze und Sperre
stellst du mit der üblichen Aktion „Gerät steuern“ ein.

## Dashboard

Das Widget **Lektrico** zeigt ein Gerät, das du in seinen Einstellungen wählst:

- für eine Ladestation: Leistung, Energie der Sitzung und Stromgrenze (live), Zustand, was den Strom
  begrenzt und Fehler, dann die Tasten **Starten**, **Stoppen**, **Sperren/Entsperren** und
  **Stromgrenze**, nur wenn Befehle erlaubt sind; die Einstellung **Ausblenden** kann
  sie einzeln weglassen, ebenso den Zustandsblock;
- für einen Zähler: die Leistung, und die Leistung pro Phase bei einem 3EM.

## Grenzen

- Ohne die Hardware entwickelt: Die Antworten der Geräte stammen aus der Bibliothek und aus den
  Tests von Home Assistant. Details können bei deiner Firmware abweichen.
- Keine automatische Erkennung: Gladys läuft in einer Sandbox ohne mDNS. Trage die Adressen ein.
- Nicht abgedeckt: Authentifizierungsmodus, LED-Helligkeit, einphasiges Laden einer 3P22K,
  Lastmanagement-Modus, Firmware-Update. Nutze dafür die Lektrico-App.
- Die 1P7K und der EM sind einphasig, mit nur einem Strom und einer Spannung.
- Lektrico dokumentiert kein Anfragelimit; die Integration liest jedes Gerät einmal pro Intervall.

## Fehlerbehebung

- **Keine Antwort**: Prüfe die Adresse, ob das Gerät im Netzwerk ist und ob nichts Gladys daran
  hindert, es zu erreichen (getrenntes WLAN oder VLAN).
- **Keine Lektrico-Ladestation und kein Lektrico-Zähler**: An dieser Adresse antwortet ein anderes
  Gerät.
- **Befehl abgelehnt**: Ist **Ladebefehle erlauben** an? Ist die Ladestation online und nicht
  gerade beim Firmware-Update?
- Ausführliche Protokolle: Setze den `LOG_LEVEL` der Integration auf `debug`.

## Danksagung

Auf Grundlage der Arbeit von Lektrico an der Bibliothek `lektricowifi` (MIT) und der
Home-Assistant-Integration `lektrico` (Apache 2.0). Nicht mit Lektrico verbunden.
