// -----------------------------------------------------------------------------
// Every text the integration produces, in the four languages of the Gladys
// interface. German says "du", Spanish "usted" (test/i18n.test.js checks it).
//
// Two kinds of tables:
//   - one table per language (NAMES, STATE_LABELS...): texts fixed in Gladys
//     in the language of the config (`language`, French by default), since a
//     device integration does not receive the user's language;
//   - multi-language objects (MESSAGES): the core picks the user's language.
// -----------------------------------------------------------------------------

export const LANGS = ['en', 'fr', 'de', 'es'];

/** Feature names, fixed when the device is added to Gladys. */
export const NAMES = {
  en: {
    connector_status: 'Connector',
    charging_state: 'Charging state',
    plugged: 'Car plugged in',
    charge: 'Charge',
    power: 'Charging power',
    meter_power: 'Power',
    power_l1: 'Power L1',
    power_l2: 'Power L2',
    power_l3: 'Power L3',
    current: 'Current',
    current_l1: 'Current L1',
    current_l2: 'Current L2',
    current_l3: 'Current L3',
    voltage: 'Voltage',
    voltage_l1: 'Voltage L1',
    voltage_l2: 'Voltage L2',
    voltage_l3: 'Voltage L3',
    session_energy: 'Session energy',
    total_energy: 'Total energy',
    dynamic_current: 'Current limit',
    locked: 'Charger locked',
    temperature: 'Temperature',
    limit_reason: 'Limited by',
    errors: 'Errors',
    online: 'Online',
  },
  fr: {
    connector_status: 'Connecteur',
    charging_state: 'État de la charge',
    plugged: 'Voiture branchée',
    charge: 'Charge',
    power: 'Puissance de charge',
    meter_power: 'Puissance',
    power_l1: 'Puissance L1',
    power_l2: 'Puissance L2',
    power_l3: 'Puissance L3',
    current: 'Courant',
    current_l1: 'Courant L1',
    current_l2: 'Courant L2',
    current_l3: 'Courant L3',
    voltage: 'Tension',
    voltage_l1: 'Tension L1',
    voltage_l2: 'Tension L2',
    voltage_l3: 'Tension L3',
    session_energy: 'Énergie de la session',
    total_energy: 'Énergie totale',
    dynamic_current: 'Limite de courant',
    locked: 'Borne verrouillée',
    temperature: 'Température',
    limit_reason: 'Limitée par',
    errors: 'Erreurs',
    online: 'En ligne',
  },
  de: {
    connector_status: 'Anschluss',
    charging_state: 'Ladezustand',
    plugged: 'Auto angesteckt',
    charge: 'Laden',
    power: 'Ladeleistung',
    meter_power: 'Leistung',
    power_l1: 'Leistung L1',
    power_l2: 'Leistung L2',
    power_l3: 'Leistung L3',
    current: 'Strom',
    current_l1: 'Strom L1',
    current_l2: 'Strom L2',
    current_l3: 'Strom L3',
    voltage: 'Spannung',
    voltage_l1: 'Spannung L1',
    voltage_l2: 'Spannung L2',
    voltage_l3: 'Spannung L3',
    session_energy: 'Energie der Sitzung',
    total_energy: 'Gesamtenergie',
    dynamic_current: 'Stromgrenze',
    locked: 'Ladestation gesperrt',
    temperature: 'Temperatur',
    limit_reason: 'Begrenzt durch',
    errors: 'Fehler',
    online: 'Online',
  },
  es: {
    connector_status: 'Conector',
    charging_state: 'Estado de la carga',
    plugged: 'Coche enchufado',
    charge: 'Carga',
    power: 'Potencia de carga',
    meter_power: 'Potencia',
    power_l1: 'Potencia L1',
    power_l2: 'Potencia L2',
    power_l3: 'Potencia L3',
    current: 'Corriente',
    current_l1: 'Corriente L1',
    current_l2: 'Corriente L2',
    current_l3: 'Corriente L3',
    voltage: 'Tensión',
    voltage_l1: 'Tensión L1',
    voltage_l2: 'Tensión L2',
    voltage_l3: 'Tensión L3',
    session_energy: 'Energía de la sesión',
    total_energy: 'Energía total',
    dynamic_current: 'Límite de corriente',
    locked: 'Cargador bloqueado',
    temperature: 'Temperatura',
    limit_reason: 'Limitada por',
    errors: 'Errores',
    online: 'En línea',
  },
};

/** Charger states (src/lektrico/model.js STATE), plus "offline". */
export const STATE_LABELS = {
  en: {
    available: 'No car',
    connected: 'Car plugged in',
    need_auth: 'Waiting for authorization',
    paused: 'Paused',
    paused_by_scheduler: 'Paused by the schedule',
    charging: 'Charging',
    error: 'Error',
    updating_firmware: 'Updating firmware',
    locked: 'Locked',
    unknown: 'Unknown',
    offline: 'Offline',
  },
  fr: {
    available: 'Pas de voiture',
    connected: 'Voiture branchée',
    need_auth: "En attente d'autorisation",
    paused: 'En pause',
    paused_by_scheduler: 'En pause (programmation)',
    charging: 'En charge',
    error: 'Erreur',
    updating_firmware: 'Mise à jour du firmware',
    locked: 'Verrouillée',
    unknown: 'Inconnu',
    offline: 'Hors ligne',
  },
  de: {
    available: 'Kein Auto',
    connected: 'Auto angesteckt',
    need_auth: 'Wartet auf Freigabe',
    paused: 'Pausiert',
    paused_by_scheduler: 'Pausiert (Zeitplan)',
    charging: 'Lädt',
    error: 'Fehler',
    updating_firmware: 'Firmware-Update',
    locked: 'Gesperrt',
    unknown: 'Unbekannt',
    offline: 'Offline',
  },
  es: {
    available: 'Sin coche',
    connected: 'Coche enchufado',
    need_auth: 'Esperando autorización',
    paused: 'En pausa',
    paused_by_scheduler: 'En pausa (programación)',
    charging: 'Cargando',
    error: 'Error',
    updating_firmware: 'Actualizando el firmware',
    locked: 'Bloqueado',
    unknown: 'Desconocido',
    offline: 'Sin conexión',
  },
};

/** `current_limit_reason` (src/lektrico/model.js LIMIT_REASONS). */
export const LIMIT_LABELS = {
  en: {
    no_limit: 'No limit',
    installation_current: 'Installation current',
    user_limit: 'User limit',
    dynamic_limit: 'Dynamic limit',
    schedule: 'Schedule',
    em_offline: 'Energy meter offline',
    em: 'Energy meter',
    ocpp: 'OCPP',
    overtemperature: 'Overtemperature',
    switching_phases: 'Switching phases',
    '1p_charging_disabled': 'Single phase disabled',
    unknown: 'Unknown',
  },
  fr: {
    no_limit: 'Aucune limite',
    installation_current: "Courant de l'installation",
    user_limit: 'Limite utilisateur',
    dynamic_limit: 'Limite dynamique',
    schedule: 'Programmation',
    em_offline: 'Compteur hors ligne',
    em: "Compteur d'énergie",
    ocpp: 'OCPP',
    overtemperature: 'Surchauffe',
    switching_phases: 'Changement de phases',
    '1p_charging_disabled': 'Monophasé désactivé',
    unknown: 'Inconnu',
  },
  de: {
    no_limit: 'Keine Grenze',
    installation_current: 'Installationsstrom',
    user_limit: 'Benutzergrenze',
    dynamic_limit: 'Dynamische Grenze',
    schedule: 'Zeitplan',
    em_offline: 'Zähler offline',
    em: 'Energiezähler',
    ocpp: 'OCPP',
    overtemperature: 'Übertemperatur',
    switching_phases: 'Phasenumschaltung',
    '1p_charging_disabled': 'Einphasig deaktiviert',
    unknown: 'Unbekannt',
  },
  es: {
    no_limit: 'Sin límite',
    installation_current: 'Corriente de la instalación',
    user_limit: 'Límite del usuario',
    dynamic_limit: 'Límite dinámico',
    schedule: 'Programación',
    em_offline: 'Contador sin conexión',
    em: 'Contador de energía',
    ocpp: 'OCPP',
    overtemperature: 'Sobretemperatura',
    switching_phases: 'Cambio de fases',
    '1p_charging_disabled': 'Monofásico desactivado',
    unknown: 'Desconocido',
  },
};

/** `active_errors.get` flags (src/lektrico/model.js ERROR_FLAGS), plus "none". */
export const ERROR_LABELS = {
  en: {
    none: 'None',
    state_e_activated: 'State E',
    overtemp: 'Overtemperature',
    critical_temp: 'Critical temperature',
    overcurrent: 'Overcurrent',
    meter_fault: 'Meter fault',
    undervoltage_error: 'Undervoltage',
    overvoltage_error: 'Overvoltage',
    rcd_error: 'Residual current (RCD)',
    cp_diode_failure: 'CP diode failure',
    contactor_failure: 'Contactor failure',
  },
  fr: {
    none: 'Aucune',
    state_e_activated: 'État E',
    overtemp: 'Surchauffe',
    critical_temp: 'Température critique',
    overcurrent: 'Surintensité',
    meter_fault: 'Défaut du compteur',
    undervoltage_error: 'Sous-tension',
    overvoltage_error: 'Surtension',
    rcd_error: 'Courant de fuite (DDR)',
    cp_diode_failure: 'Défaut de la diode CP',
    contactor_failure: 'Défaut du contacteur',
  },
  de: {
    none: 'Keine',
    state_e_activated: 'Zustand E',
    overtemp: 'Übertemperatur',
    critical_temp: 'Kritische Temperatur',
    overcurrent: 'Überstrom',
    meter_fault: 'Zählerfehler',
    undervoltage_error: 'Unterspannung',
    overvoltage_error: 'Überspannung',
    rcd_error: 'Fehlerstrom (FI)',
    cp_diode_failure: 'CP-Diodenfehler',
    contactor_failure: 'Schützfehler',
  },
  es: {
    none: 'Ninguno',
    state_e_activated: 'Estado E',
    overtemp: 'Sobretemperatura',
    critical_temp: 'Temperatura crítica',
    overcurrent: 'Sobrecorriente',
    meter_fault: 'Fallo del contador',
    undervoltage_error: 'Subtensión',
    overvoltage_error: 'Sobretensión',
    rcd_error: 'Corriente de fuga (RCD)',
    cp_diode_failure: 'Fallo del diodo CP',
    contactor_failure: 'Fallo del contactor',
  },
};

export const pick = (table, language) => table[language] ?? table.fr;

/** The errors as one text (never empty: Gladys ignores an empty text). */
export function errorsLabel(language, flags) {
  const labels = pick(ERROR_LABELS, language);
  return flags.length === 0 ? labels.none : flags.map((flag) => labels[flag] ?? flag).join(', ');
}

/** Widget texts (the widget receives the user's language). */
export const WIDGET_TEXT = {
  en: {
    power: 'Power',
    session: 'Session',
    limit: 'Limit',
    state: 'State',
    limitedBy: 'Limited by',
    errors: 'Errors',
    start: 'Start',
    stop: 'Stop',
    lock: 'Lock',
    unlock: 'Unlock',
    setCurrent: 'Current limit',
    currentField: 'Current limit (A, 0 pauses)',
    pick: 'Pick a Lektrico device in the widget settings.',
    unknownDevice: 'This device is no longer configured in the integration.',
  },
  fr: {
    power: 'Puissance',
    session: 'Session',
    limit: 'Limite',
    state: 'État',
    limitedBy: 'Limitée par',
    errors: 'Erreurs',
    start: 'Démarrer',
    stop: 'Arrêter',
    lock: 'Verrouiller',
    unlock: 'Déverrouiller',
    setCurrent: 'Limite de courant',
    currentField: 'Limite de courant (A, 0 = pause)',
    pick: 'Choisissez un appareil Lektrico dans les réglages du widget.',
    unknownDevice: "Cet appareil n'est plus configuré dans l'intégration.",
  },
  de: {
    power: 'Leistung',
    session: 'Sitzung',
    limit: 'Grenze',
    state: 'Zustand',
    limitedBy: 'Begrenzt durch',
    errors: 'Fehler',
    start: 'Starten',
    stop: 'Stoppen',
    lock: 'Sperren',
    unlock: 'Entsperren',
    setCurrent: 'Stromgrenze',
    currentField: 'Stromgrenze (A, 0 = Pause)',
    pick: 'Wähle in den Widget-Einstellungen ein Lektrico-Gerät.',
    unknownDevice: 'Dieses Gerät ist in der Integration nicht mehr eingerichtet.',
  },
  es: {
    power: 'Potencia',
    session: 'Sesión',
    limit: 'Límite',
    state: 'Estado',
    limitedBy: 'Limitada por',
    errors: 'Errores',
    start: 'Iniciar',
    stop: 'Detener',
    lock: 'Bloquear',
    unlock: 'Desbloquear',
    setCurrent: 'Límite de corriente',
    currentField: 'Límite de corriente (A, 0 = pausa)',
    pick: 'Elija un dispositivo Lektrico en los ajustes del widget.',
    unknownDevice: 'Este dispositivo ya no está configurado en la integración.',
  },
};

/** Messages: multi-language objects, Gladys shows the user's language. */
export const MESSAGES = {
  notConfigured: {
    en: 'Enter the IP address of your Lektrico charger or meter in the configuration.',
    fr: "Saisissez l'adresse IP de votre borne ou compteur Lektrico dans la configuration.",
    de: 'Trage die IP-Adresse deiner Lektrico-Ladestation oder deines Zählers in der Konfiguration ein.',
    es: 'Introduzca la dirección IP de su cargador o contador Lektrico en la configuración.',
  },
  initFailed: {
    en: 'The integration could not start: see its logs.',
    fr: "L'intégration n'a pas pu démarrer : voyez ses journaux.",
    de: 'Die Integration konnte nicht starten: Sieh in ihre Protokolle.',
    es: 'La integración no ha podido arrancar: consulte sus registros.',
  },
  invalidHosts: (list) => ({
    en: `Ignored, not an address: ${list}`,
    fr: `Ignoré, ce n'est pas une adresse : ${list}`,
    de: `Ignoriert, keine Adresse: ${list}`,
    es: `Ignorado, no es una dirección: ${list}`,
  }),
  failure: {
    unreachable: (where) => ({
      en: `${where}: no answer. Check the address and that the device is on the network.`,
      fr: `${where} : pas de réponse. Vérifiez l'adresse et que l'appareil est sur le réseau.`,
      de: `${where}: keine Antwort. Prüfe die Adresse und ob das Gerät im Netzwerk ist.`,
      es: `${where}: sin respuesta. Compruebe la dirección y que el dispositivo está en la red.`,
    }),
    not_lektrico: (where) => ({
      en: `${where}: this is not a Lektrico charger or meter.`,
      fr: `${where} : ce n'est pas une borne ou un compteur Lektrico.`,
      de: `${where}: Das ist keine Lektrico-Ladestation und kein Lektrico-Zähler.`,
      es: `${where}: no es un cargador ni un contador Lektrico.`,
    }),
    rejected: (where) => ({
      en: `${where}: the device refused the command.`,
      fr: `${where} : l'appareil a refusé la commande.`,
      de: `${where}: Das Gerät hat den Befehl abgelehnt.`,
      es: `${where}: el dispositivo ha rechazado la orden.`,
    }),
    http: (where) => ({
      en: `${where}: unexpected answer from the device.`,
      fr: `${where} : réponse inattendue de l'appareil.`,
      de: `${where}: unerwartete Antwort des Geräts.`,
      es: `${where}: respuesta inesperada del dispositivo.`,
    }),
  },
  testOk: (name, model, serial) => ({
    en: `${name}: Lektrico ${model}, serial ${serial}, answers.`,
    fr: `${name} : Lektrico ${model}, n° de série ${serial}, répond.`,
    de: `${name}: Lektrico ${model}, Seriennummer ${serial}, antwortet.`,
    es: `${name}: Lektrico ${model}, n.º de serie ${serial}, responde.`,
  }),
  controlDisabled: {
    en: 'Charger control is off: turn on "Allow charge commands" in the configuration.',
    fr: 'Le pilotage est désactivé : activez « Autoriser les commandes de charge » dans la configuration.',
    de: 'Die Steuerung ist aus: Schalte „Ladebefehle erlauben“ in der Konfiguration ein.',
    es: 'El control está desactivado: active «Permitir órdenes de carga» en la configuración.',
  },
  unknownCharger: {
    en: 'Unknown charger, or it has not answered since the integration started.',
    fr: "Borne inconnue, ou elle n'a pas répondu depuis le démarrage de l'intégration.",
    de: 'Unbekannte Ladestation, oder sie hat seit dem Start der Integration nicht geantwortet.',
    es: 'Cargador desconocido, o no ha respondido desde el inicio de la integración.',
  },
  notACharger: {
    en: 'This device is an energy meter: it has no charge to control.',
    fr: "Cet appareil est un compteur d'énergie : il n'a pas de charge à piloter.",
    de: 'Dieses Gerät ist ein Energiezähler: Es gibt keine Ladung zu steuern.',
    es: 'Este dispositivo es un contador de energía: no tiene carga que controlar.',
  },
  currentOutOfRange: (min, max) => ({
    en: `The current limit is 0 (pause) or ${min} to ${max} A.`,
    fr: `La limite de courant vaut 0 (pause) ou de ${min} à ${max} A.`,
    de: `Die Stromgrenze ist 0 (Pause) oder ${min} bis ${max} A.`,
    es: `El límite de corriente es 0 (pausa) o de ${min} a ${max} A.`,
  }),
  currentSet: (amps) => ({
    en: `Current limit set to ${amps} A.`,
    fr: `Limite de courant réglée à ${amps} A.`,
    de: `Stromgrenze auf ${amps} A gesetzt.`,
    es: `Límite de corriente ajustado a ${amps} A.`,
  }),
  done: {
    start: {
      en: 'Charge started.',
      fr: 'Charge démarrée.',
      de: 'Laden gestartet.',
      es: 'Carga iniciada.',
    },
    stop: {
      en: 'Charge stopped.',
      fr: 'Charge arrêtée.',
      de: 'Laden gestoppt.',
      es: 'Carga detenida.',
    },
    override_schedule: {
      en: 'Charging now, schedule overridden.',
      fr: 'Charge immédiate, programmation ignorée.',
      de: 'Lädt jetzt, Zeitplan übergangen.',
      es: 'Cargando ahora, programación ignorada.',
    },
    lock: {
      en: 'Charger locked.',
      fr: 'Borne verrouillée.',
      de: 'Ladestation gesperrt.',
      es: 'Cargador bloqueado.',
    },
    unlock: {
      en: 'Charger unlocked.',
      fr: 'Borne déverrouillée.',
      de: 'Ladestation entsperrt.',
      es: 'Cargador desbloqueado.',
    },
  },
  unknownCommand: {
    en: 'Unknown command: update the integration.',
    fr: "Commande inconnue : mettez à jour l'intégration.",
    de: 'Unbekannter Befehl: Aktualisiere die Integration.',
    es: 'Orden desconocida: actualice la integración.',
  },
  readOnly: {
    en: 'This feature cannot be controlled.',
    fr: 'Cette fonctionnalité ne se pilote pas.',
    de: 'Diese Funktion lässt sich nicht steuern.',
    es: 'Esta función no se puede controlar.',
  },
  noCurrentReceived: {
    en: 'No current received: Gladys 5.2.0 or later is needed.',
    fr: 'Aucun courant reçu : Gladys 5.2.0 ou plus récent est nécessaire.',
    de: 'Kein Strom erhalten: Gladys 5.2.0 oder neuer ist nötig.',
    es: 'No se ha recibido ninguna corriente: se necesita Gladys 5.2.0 o posterior.',
  },
};

/** One message from several, line by line. */
export function joinMessages(messages, separator = '\n') {
  const result = {};
  for (const lang of LANGS) {
    result[lang] = messages.map((message) => message[lang]).join(separator);
  }
  return result;
}

/**
 * A failure shown in red by Gladys: the handler throws it, its message is the
 * multi-language object (the core picks the user's language).
 */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.name = 'ActionFailure';
    this.text = text;
    this.message = text;
  }
}
