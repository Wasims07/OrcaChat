/**
 * The German dictionary — a translation of `en.ts`, which remains the contract.
 * Keys must never be renamed, added or removed; only the values are translated.
 * Placeholders such as {version} are interpolated by `t()` and stay verbatim.
 */
export const de = {
  // ---------- Common ----------
  "common.cancel": "Abbrechen",
  "common.clear": "Leeren",
  "common.close": "Schließen",
  "common.save": "Speichern",
  "common.delete": "Löschen",
  "common.copy": "Kopieren",
  "common.copied": "Kopiert",
  "common.add": "Hinzufügen",
  "common.edit": "Bearbeiten",
  "common.view": "Ansehen",
  "common.preview": "Vorschau",
  "common.download": "Herunterladen",
  "common.loading": "Wird geladen…",
  "common.loadingPreview": "Vorschau wird geladen…",
  "common.loadingPdf": "PDF wird geladen…",
  "common.loadingContent": "Inhalt wird geladen…",
  "common.retry": "Erneut versuchen",
  "common.dismiss": "Ausblenden",
  "common.saving": "Wird gespeichert",
  "common.saved": "Gespeichert",
  "common.apply": "Anwenden",
  "common.file": "Datei",
  "common.document": "Dokument",
  "common.readFailed": "Datei konnte nicht gelesen werden",
  "common.previewFailed": "Vorschau konnte nicht erstellt werden",
  "common.sheetFailed": "Tabelle konnte nicht geladen werden",
  "common.previewUnavailable":
    "Für diesen Dateityp ist keine Vorschau verfügbar. Zum lokalen Öffnen herunterladen.",
  "common.truncated": "... (Vorschau gekürzt)",

  // ---------- Settings: shell ----------
  "settings.close": "Einstellungen schließen",
  "settings.navLabel": "Einstellungsbereiche",
  "settings.version": "Version {version}",
  "settings.appName": "OrcaChat",
  "settings.subtitle": "Einstellungen werden nur auf diesem Gerät gespeichert",
  "settings.tab.general": "Allgemein",
  "settings.tab.data": "Daten & Datenschutz",
  "settings.tab.about": "Über",
  "settings.railHint":
    "Chats werden nach 7 Tagen Inaktivität automatisch gelöscht. Angeheftete und archivierte Chats bleiben erhalten.",
  "settings.back": "Zurück",

  // ---------- Settings: profile ----------
  "settings.profile.title": "Profil",
  "settings.profile.description": "Wie du in dieser App erscheinst.",
  "settings.profile.displayName": "Anzeigename",
  "settings.profile.displayNameDesc":
    "Wird unter deinem Profil in der Seitenleiste angezeigt.",
  "settings.profile.namePlaceholder": "Dein Name",
  "settings.profile.language": "Sprache",
  "settings.saveChanges": "Änderungen speichern",
  "settings.saved": "Gespeichert",

  // ---------- Settings: appearance ----------
  "settings.appearance.title": "Darstellung",
  "settings.appearance.description": "Wähle, wie OrcaChat für dich aussieht.",
  "settings.appearance.theme": "Design",
  "settings.appearance.themeDesc":
    "Wird sofort angewendet und auf diesem Gerät gespeichert.",
  "settings.appearance.themeLabel": "Design",

  // ---------- Settings: theme ----------
  "settings.theme.dark": "Dunkel",
  "settings.theme.light": "Hell",
  "settings.theme.system": "System",

  // ---------- Settings: about ----------
  "settings.about.tagline":
    "Eine moderne KI-Chat-Plattform, gebaut für Datenschutz und Geschwindigkeit.",

  // ---------- Settings: privacy ----------
  "settings.privacy.title": "Datenschutz & Einwilligung",
  "settings.privacy.description":
    "Keine Tracking-Cookies, und es werden keine E-Mail-Adressen oder Telefonnummern erfasst.",
  "settings.privacy.consentStatus": "Einwilligungsstatus",
  "settings.privacy.accepted": "Akzeptiert am {date}",
  "settings.privacy.notAccepted":
    "Du hast die Datenschutzhinweise noch nicht akzeptiert.",
  "settings.privacy.review": "Prüfen",
  "settings.privacy.revoke": "Widerrufen",

  // ---------- Settings: capabilities ----------
  "settings.capabilities.title": "Funktionen",
  "settings.capabilities.description": "Was diese Version kann.",
  "settings.capabilities.multiProvider.title": "Unterstützung mehrerer Anbieter",
  "settings.capabilities.multiProvider.description":
    "Verbinde OpenAI, Anthropic, Gemini und mehr. Nutze deinen eigenen API-Schlüssel oder starte im kostenlosen Tarif.",
  "settings.capabilities.privacy.title": "Datenschutzorientierte Architektur",
  "settings.capabilities.privacy.description":
    "Deine Unterhaltungen bleiben auf deinem Gerät. Keine Konten, kein Tracking, keine serverseitige Historie.",
  "settings.capabilities.search.title": "Integrierte Websuche",
  "settings.capabilities.search.description":
    "Antworten in Echtzeit mit nummerierten Quellen, dazu ein Deep-Research-Modus, der Seiten vollständig liest.",
  "settings.capabilities.files.title": "Datei- und Dokumentenanalyse",
  "settings.capabilities.files.description":
    "Lade PDFs, Tabellen und Bilder hoch oder erzeuge aus einer Eingabe ein fertiges Dokument.",
  "settings.capabilities.extensible.title": "Open & erweiterbar",
  "settings.capabilities.extensible.description":
    "Selbst hostbar, anpassbar und darauf ausgelegt, mit dir zu wachsen.",

  // ---------- Settings: legal ----------
  "settings.legal.title": "Rechtliches",
  "settings.legal.description":
    "Die vollständigen Nutzungsbedingungen und die vollständige Datenschutzerklärung.",
  "settings.legal.terms": "Nutzungsbedingungen",
  "settings.legal.termsDesc": "Gültig ab September 2026.",
  "settings.legal.privacyPolicy": "Datenschutzerklärung",
  "settings.legal.privacyPolicyDesc":
    "Was auf deinem Gerät gespeichert wird und wie lange.",

  "terms.title": "Nutzungsbedingungen",
  "terms.effectiveDate": "Gültig ab: September 2026",
  "terms.agreement": "1. Zustimmung zu den Bedingungen",
  "terms.agreement.body":
    'Wenn du OrcaChat ("den Dienst") aufrufst oder nutzt, akzeptierst du diese Nutzungsbedingungen. Wenn du nicht zustimmst, darfst du den Dienst nicht nutzen.',
  "terms.service": "2. Beschreibung des Dienstes",
  "terms.service.body":
    "OrcaChat ist eine KI-gestützte Chat-Plattform, die Nutzer mit Drittanbietern von Sprachmodellen verbindet. Der Dienst fungiert als Schnittstelle; er erzeugt keine KI-Ausgaben selbst. Alle Unterhaltungen werden lokal auf deinem Gerät gespeichert und nicht auf unseren Servern aufbewahrt.",
  "terms.responsibilities": "3. Pflichten der Nutzer",
  "terms.responsibilities.intro": "Du bist allein verantwortlich für:",
  "terms.responsibilities.keys":
    "Die Geheimhaltung deiner API-Schlüssel, sofern zutreffend.",
  "terms.responsibilities.content": "Alle Inhalte, die du über den Dienst einreichst.",
  "terms.responsibilities.laws":
    "Dass deine Nutzung den geltenden Gesetzen sowie den Nutzungsrichtlinien aller Drittanbieter entspricht, die du verbindest.",
  "terms.acceptableUse": "4. Zulässige Nutzung",
  "terms.acceptableUse.body":
    "Du verpflichtest dich, den Dienst nicht zur Erzeugung oder Verbreitung rechtswidriger, schädlicher, betrügerischer oder rechtsverletzender Inhalte zu nutzen. Du darfst die technischen Beschränkungen des Dienstes nicht umgehen, überlasten oder aufheben.",
  "terms.providers": "5. Drittanbieter",
  "terms.providers.body":
    "Antworten von KI-Modellen stammen von unabhängigen Drittanbieterdiensten (z. B. OpenAI, Anthropic, Google). Deine Nutzung dieser Anbieter unterliegt deren jeweiligen Bedingungen und Datenschutzerklärungen. OrcaChat kontrolliert, befürwortet oder garantiert nicht die Richtigkeit der Ausgaben von Drittanbietern.",
  "terms.ip": "6. Geistiges Eigentum",
  "terms.ip.body":
    "Alle Rechte am Code, am Design und am Branding des Dienstes sind vorbehalten. Die vollständigen Rechte an jedem Inhalt, den du mit dem Dienst erstellst, bleiben bei dir.",
  "terms.disclaimer": "7. Gewährleistungsausschluss",
  "terms.disclaimer.body":
    "Der Dienst wird ohne jede Gewährleistung „wie besehen“ und „wie verfügbar“ bereitgestellt. KI-generierte Ausgaben können ungenau oder unvollständig sein und sollten nicht als Fachberatung behandelt werden.",
  "terms.liability": "8. Haftungsbeschränkung",
  "terms.liability.body":
    "Soweit gesetzlich zulässig, haftet OrcaChat nicht für mittelbare, zufällige, besondere oder Folgeschäden, die aus deiner Nutzung des Dienstes entstehen.",
  "terms.modifications": "9. Änderungen",
  "terms.modifications.body":
    "Wir behalten uns vor, diese Bedingungen jederzeit zu aktualisieren. Wesentliche Änderungen werden im Dienst umgesetzt. Die weitere Nutzung nach Inkrafttreten gilt als Zustimmung.",
  "terms.contact": "10. Kontakt",
  "terms.contact.body":
    "Fragen zu diesen Bedingungen richtest du über den Bereich {settings} in der Anwendung an.",

  "privacy.title": "Datenschutzerklärung",
  "privacy.effectiveDate": "Gültig ab: September 2026",
  "privacy.overview": "Überblick",
  "privacy.overview.body":
    "OrcaChat ist nach dem Grundsatz Datenschutz als Leitprinzip entworfen. Diese Erklärung beschreibt, welche wenigen Daten der Dienst verarbeitet und wie sie geschützt werden.",
  "privacy.notCollected": "Daten, die wir nicht erheben",
  "privacy.notCollected.intro": "Wir erheben, speichern oder haben keinen Zugriff auf:",
  "privacy.notCollected.conversations": "Deine Unterhaltungen oder den Chatverlauf.",
  "privacy.notCollected.credentials":
    "Zugangsdaten, E-Mail-Adressen oder Telefonnummern.",
  "privacy.notCollected.behaviour":
    "Nutzungsverhalten, Geräte-Fingerabdrücke oder Analyseprofile.",
  "privacy.storedLocally": "Lokal auf deinem Gerät gespeicherte Daten",
  "privacy.storedLocally.body":
    "Alle Chatdaten, Einstellungen und Präferenzen werden ausschließlich im lokalen Speicher deines Browsers (IndexedDB) abgelegt und sind im Ruhezustand verschlüsselt. Diese Daten verlassen dein Gerät nur, wenn du sie ausdrücklich exportierst.",
  "privacy.thirdParty": "Von Drittanbietern verarbeitete Daten",
  "privacy.thirdParty.body":
    "Wenn du eine Nachricht sendest, wird deine Eingabe an den von dir gewählten KI-Modellanbieter weitergeleitet (z. B. OpenAI, Anthropic, Google). Diese Anbieter verarbeiten deine Eingabe, um eine Antwort zu erzeugen. Wir beeinflussen nicht, wie sie nach der Verarbeitung mit den Daten umgehen. Details findest du in der Datenschutzerklärung des jeweiligen Anbieters.",
  "privacy.serverSide": "Serverseitige Daten",
  "privacy.serverSide.body":
    "Der Dienst kann zur Ausführung der API temporär Metadaten der Anfrage (z. B. Ratenbegrenzungs-IDs, Zeitstempel) im Arbeitsspeicher verarbeiten. Diese Daten sind flüchtig, werden nicht gespeichert und nach Abschluss der Anfrage verworfen.",
  "privacy.cookies": "Cookies & Tracking",
  "privacy.cookies.body":
    "OrcaChat verwendet keine Tracking-Cookies, Analyse-Skripte oder Werbetechnologien. Vom Dienst werden keine Drittanbieter-Cookies gesetzt.",
  "privacy.retention": "Datenaufbewahrung & Löschung",
  "privacy.retention.body":
    "Alle Daten bleiben auf deinem Gerät und werden nie an uns übertragen. Chats ohne Aktivität über mehr als 7 Tage werden automatisch von diesem Gerät gelöscht; das Öffnen oder Beantworten eines Chats startet die 7-Tage-Frist neu. Angeheftete und archivierte Chats sind ausgenommen und bleiben erhalten, bis du sie entfernst. Die Bereinigung läuft nur, solange die App geöffnet ist – Daten auf einem Gerät, das du nicht besucht hast, können daher bis zum nächsten Öffnen der App auf dem Datenträger verbleiben. Du kannst den gesamten Verlauf außerdem jederzeit unter {settings} → {clearHistory} löschen. Diese Aktion ist sofort und unwiderruflich.",
  "privacy.rights": "Deine Rechte",
  "privacy.rights.intro":
    "Je nach Rechtsordnung stehen dir Rechte aus Datenschutzgesetzen wie der DSGVO (EU/EWR) oder dem CCPA/CPRA (Kalifornien) zu. Da wir deine personenbezogenen Daten weder erheben noch speichern, werden diese Rechte direkt in der App ausgeübt:",
  "privacy.rights.access": "Auskunft & Übertragbarkeit",
  "privacy.rights.accessBody": "Exportiere deine Daten jederzeit unter {settings}.",
  "privacy.rights.erasure": "Löschung",
  "privacy.rights.erasureBody":
    "lösche alle Daten sofort unter {settings} → {clearHistory}.",
  "privacy.rights.rectification": "Berichtigung",
  "privacy.rights.rectificationBody":
    "bearbeite deinen Profilnamen direkt in den {settings}.",
  "privacy.children": "Datenschutz für Kinder",
  "privacy.children.body":
    "OrcaChat richtet sich nicht an Personen unter 13 Jahren (oder unter dem in deiner Rechtsordnung geltenden Einwilligungsalter). Wir erheben wissentlich keine Daten von Kindern.",
  "privacy.changes": "Änderungen dieser Erklärung",
  "privacy.changes.body":
    "Wir können diese Datenschutzerklärung von Zeit zu Zeit aktualisieren. Wesentliche Änderungen werden im Dienst umgesetzt. Die weitere Nutzung nach Inkrafttreten gilt als Zustimmung.",
  "privacy.contact": "Kontakt",
  "privacy.contact.body":
    "Fragen zum Datenschutz richtest du über den Bereich {settings} in der Anwendung an.",

  // ---------- Settings: retention ----------
  "settings.retention.title": "Aufbewahrung",
  "settings.retention.description":
    "Wie lange Unterhaltungen auf diesem Gerät gespeichert bleiben.",
  "settings.retention.auto": "Automatische Bereinigung",
  "settings.retention.autoDesc":
    "Chats ohne Aktivität über 7 Tage werden automatisch gelöscht, um Speicherplatz zu sparen. Das Öffnen oder Beantworten eines Chats setzt die Frist zurück.",
  "settings.retention.exempt": "Von der Bereinigung ausgenommen",
  "settings.retention.exemptDesc":
    "Angeheftete und archivierte Chats werden nie automatisch gelöscht. Leere unten den gesamten Verlauf, wenn du sie entfernen möchtest.",

  // ---------- Settings: your data ----------
  "settings.data.title": "Deine Daten",
  "settings.data.description": "Alles wird lokal in diesem Browser gespeichert.",
  "settings.data.clearTitle": "Chatverlauf leeren",
  "settings.data.clearMessage":
    "Möchtest du wirklich den gesamten Chatverlauf löschen? Das kann nicht rückgängig gemacht werden.",
  "settings.data.openChat": "Unterhaltung öffnen",
  "settings.data.unarchive": "Aus Archiv holen",
  "settings.data.archivedChats": "Archivierte Chats",
  "settings.data.deleteAllTitle": "Alle Unterhaltungen löschen",
  "settings.data.deleteAllBody":
    "Entfernt dauerhaft jede gespeicherte Unterhaltung von diesem Gerät, einschließlich archivierter und angehefteter Chats. Das lässt sich nicht rückgängig machen.",
  "settings.data.clearAll": "Gesamten Verlauf löschen",

  // ---------- Settings: archived chats ----------
  "settings.archived.countOne":
    "{count} Chat archiviert. Archivierte Chats sind von der automatischen Löschung nach 7 Tagen ausgenommen.",
  "settings.archived.countMany":
    "{count} Chats archiviert. Archivierte Chats sind von der automatischen Löschung nach 7 Tagen ausgenommen.",
  "settings.archived.empty": "Nichts archiviert",
  "settings.archived.emptyHint":
    "Von dir archivierte Chats erscheinen hier, bleiben aus der Seitenleiste heraus und werden nie automatisch gelöscht.",
  "settings.archived.chatNoun": "Chat",
  "settings.archived.unarchiveLabel": "{title} aus dem Archiv holen",
  "settings.archived.deleteLabel": "{title} löschen",

  // ---------- Settings: timestamps ----------
  "settings.time.justNow": "Gerade eben",
  "settings.time.minutesAgo": "vor {minutes} Min.",
  "settings.time.hoursAgo": "vor {hours} Std.",

  // ---------- Sidebar ----------
  "sidebar.close": "Seitenleiste schließen",
  "sidebar.newChat": "Neuer Chat",
  "sidebar.notes": "Notizen",
  "sidebar.settings": "Einstellungen",
  "sidebar.openSettings": "Einstellungen öffnen",
  "sidebar.workspace": "Arbeitsbereich",
  "sidebar.tagline": "Datenschutzorientierter KI-Chat",

  // ---------- Chat history ----------
  "history.title": "Chatverlauf",
  "history.pinned": "Angeheftet",
  "history.today": "Heute",
  "history.empty": "Noch keine Chats",
  "history.emptyHint": "Starte eine neue Unterhaltung",
  "history.options": "Chat-Optionen",
  "history.rename": "Umbenennen",
  "history.delete": "Löschen",
  "history.deleteTitle": "Chat löschen",
  "history.deleteMessage":
    "Möchtest du „{title}“ wirklich löschen? Das kann nicht rückgängig gemacht werden.",
  "history.chats": "Chats",
  "history.pinChat": "Chat anheften",
  "history.unpin": "Loslösen",
  "history.archive": "Archivieren",

  // ---------- Chat search ----------
  "search.allMessages": "Alle Nachrichten durchsuchen",
  "search.clear": "Suche leeren",
  "search.noMatches": "Keine Treffer",
  "search.tryDifferent": "Versuche ein anderes Wort oder eine andere Formulierung",
  "search.results": "Ergebnisse",

  // ---------- Message bubble ----------
  "message.copy": "Nachricht kopieren",
  "message.edit": "Nachricht bearbeiten",
  "message.regenerate": "Neu generieren",
  "message.websites": "Quellenwebsites ansehen",
  "message.continue": "Fortsetzen",
  "message.downloadImage": "Bild herunterladen",
  "message.loadingContent": "Inhalt wird geladen…",
  "message.thinking": "Denkt nach…",
  "message.websitesLabel": "Websites",
  "message.imageFailed": "Dieses Bild konnte nicht angezeigt werden.",
  "message.previewAttachment": "{name} ansehen",
  "message.error": "⚠️ **Fehler:**",
  "message.imageError":
    "Bildgenerierung fehlgeschlagen. Bitte versuche es erneut.",
  "message.imageUnreachable":
    "Der Server war zum Generieren des Bildes nicht erreichbar.",

  // ---------- Composer ----------
  "composer.loadingPreview": "Vorschau wird geladen…",
  "composer.processingFiles": "Dateien werden verarbeitet…",
  "composer.resize": "Breite des Chatfensters anpassen",
  "composer.scrollLatest": "Zum Neuesten scrollen",
  "composer.listening": "Wird aufgenommen…",
  "composer.aspectRatio": "Bildseitenverhältnis",
  "composer.imageFormat": "Bildformat",
  "composer.jpegHint":
    "JPEG ist deutlich kleiner; PNG behält scharfe Kanten und Text",
  "composer.add": "Hinzufügen",
  "composer.addFiles": "Dateien hinzufügen",
  "composer.addFilesHint": "Dateien oder Fotos hinzufügen (Ctrl+U)",
  "composer.voiceLanguage": "Sprache für Spracheingabe festlegen",
  "composer.stop": "Generierung stoppen",
  "composer.send": "Senden",
  "composer.modeImage": "Bild",
  "composer.modeDeepSearch": "Tiefe Suche",
  "composer.modeDocument": "Dokument",
  "composer.turnOff": "{mode} ausschalten",
  "composer.imageOn": "Bildmodus ist an — zum Ausschalten klicken",
  "composer.imageOff": "Die nächste Nachricht erzeugt ein Bild",
  "composer.deepSearchOn":
    "Tiefe Suche ist an — zum Ausschalten klicken",
  "composer.documentOn":
    "Dokumentmodus ist an — zum Ausschalten klicken",
  "composer.documentOff":
    "Die nächste Nachricht schreibt ein Dokument, das du als PDF oder DOCX herunterladen kannst",
  "composer.websitesOn":
    "Websites an — das Web in Echtzeit durchsuchen (zum Ausschalten klicken)",
  "composer.websitesOff":
    "Websites aus — das Web in Echtzeit durchsuchen (zum Einschalten klicken)",
  "composer.websitesOnLabel": "Websites (an)",
  "composer.websitesOffLabel": "Websites (aus)",
  "composer.voiceLanguageLabel": "Spracheingabe-Sprache",
  "composer.startVoice": "Spracheingabe",
  "composer.stopVoice": "Spracheingabe beenden",
  "composer.collapseWidth": "Auf kompakte Breite einklappen",
  "composer.expandWidth": "Auf volle Breite ausdehnen",
  "composer.queued":
    "In der Warteschlange — wird gesendet, sobald die aktuelle Antwort fertig ist",
  "composer.dropFiles": "Dateien hier ablegen",
  "composer.maxFileSize": "Max. 1GB pro Datei",
  "composer.fileTooLarge": "⚠️ {names} überschreitet das Limit von 100MB",
  "composer.freeLimitBanner":
    "Du hast deine 10 kostenlosen Antworten in diesem Chat aufgebraucht. Starte einen neuen Chat für ein frisches Kontingent.",
  "composer.linkBlockedTitle": "Dabei kann ich nicht helfen.",
  "composer.linkBlockedDesc":
    "Dieser Link wurde aus deiner Nachricht entfernt und wurde weder geladen noch geprüft.",
  "composer.describeImage": "Beschreibe das zu erzeugende Bild",
  "composer.quotaLeft": "Heute noch {remaining} von {limit}",
  "composer.quotaExhausted":
    "Tageslimit erreicht — wird um Mitternacht zurückgesetzt",
  "composer.placeholderImage":
    "Beschreibe das zu erzeugende Bild...",
  "composer.placeholderResearch":
    "Stelle eine Frage für eine gründliche Recherche...",
  "composer.placeholderDocument":
    "Beschreibe das zu schreibende Dokument, z. B. „einen Lebenslauf für die Stelle als Data Analyst“…",
  "composer.placeholderFiles":
    "Frage etwas zur angehängten Datei...",
  "composer.placeholderDefault": "Frag mich alles...",
  "composer.voiceUnsupported":
    "Spracheingabe wird hier nicht unterstützt (versuche Chrome oder Edge)",
  "composer.micInsecure":
    "Das Mikrofon ist gesperrt, weil diese Seite nicht über https:// oder localhost läuft. Öffne die App auf localhost, um die Spracheingabe zu nutzen.",
  "composer.micDenied":
    "Mikrofonzugriff verweigert. Erlaube den Mikrofonzugriff in der Adressleiste und versuche es erneut.",
  "composer.imageNoPreview":
    "📷 Bilddatei (keine Vorschau verfügbar)",
  "composer.fileReadError": "❌ Fehler beim Lesen der Datei",
  "composer.unknownType": "Unbekannt",
  "composer.noContent": "Kein Inhalt zum Anzeigen",
  "composer.imagePreviewFooter": "🖼️ Bildvorschau",
  "composer.textPreviewFooter":
    "📄 Textvorschau (erste 5000 Zeichen)",

  // ---------- New chat ----------
  "newChat.title": "Wobei kann ich helfen?",
  "newChat.subtitle":
    "Zwei gemeinsame Modellpools zum Start — oder bring deinen eigenen Schlüssel von einem beliebigen Anbieter mit.",
  "newChat.badgeResearch": "Tiefe Recherche liest ganze Seiten",
  "newChat.badgeDocuments": "Dokumente lassen sich als PDF & DOCX exportieren",
  "newChat.badgeEngines": "8 Suchmaschinen, 0 Schlüssel nötig",

  // ---------- Chat thread ----------
  "chat.freeLimitMessage":
    "Du hast deine 10 kostenlosen Antworten in diesem Chat aufgebraucht. Starte einen neuen Chat oder füge dein eigenes Modell hinzu, um fortzufahren.",
  "chat.failedResponse": "Keine Antwort von der KI erhalten",
  "chat.connectFailed":
    "Verbindung zum KI-Dienst fehlgeschlagen. Bitte versuche es erneut.",
  "chat.continueFailed": "Fortsetzung fehlgeschlagen",
  "chat.regenerateFailed": "Neu generieren fehlgeschlagen",
  "chat.regenerateFailedRetry":
    "Neu generieren fehlgeschlagen. Bitte versuche es erneut.",
  "chat.filesOnly": "Bitte analysiere die angehängten Dateien:",
  "chat.generatingImage": "Bild wird erzeugt…",
  "chat.researching": "Quellen werden recherchiert…",
  "chat.pdfNoText": "Das PDF enthält keinen extrahierbaren Text.",
  "chat.fileNoText":
    "In dieser Datei wurde kein extrahierbarer Text gefunden.",

  // ---------- Model selector ----------
  "model.select": "Modell auswählen",
  "model.searchPlaceholder":
    "Modelle suchen oder Anbieter/Modell-ID einfügen…",
  "model.close": "Modellauswahl schließen",
  "model.noMatches": "Keine passenden Modelle",
  "model.baseModel": "Basismodell",
  "model.noMatchesHint":
    "Versuche einen anderen Namen oder füge deinen eigenen Schlüssel hinzu.",
  "model.addKey": "Schlüssel hinzufügen",
  "model.emptyHint":
    "Füge unten deinen eigenen Schlüssel hinzu, um deine eigenen Modelle zu nutzen — OpenAI, Anthropic, Gemini, Ollama und mehr.",
  "model.hint.orcaO":
    "Kostenlos · OpenRouter · wählt automatisch das schnellste gesunde Modell",
  "model.hint.orcaG":
    "Groq · wählt automatisch das schnellste gesunde Modell",

  // ---------- Models manager ----------
  "models.close": "Modellverwaltung schließen",
  "models.namePlaceholder": "z. B. Mein Assistent, GPT-5, Llama 3",
  "models.baseUrlPlaceholder": "https://api.mistral.ai/v1",
  "models.keyPlaceholder": "API-Schlüssel einfügen",
  "models.paste": "Aus der Zwischenablage einfügen",
  "models.pasteKey": "API-Schlüssel aus der Zwischenablage einfügen",
  "models.remove": "Modell entfernen",
  "models.title": "Modelle",
  "models.subtitle": "Verbinde einen Anbieter mit deinem eigenen API-Schlüssel",
  "models.countAdded": "{count} hinzugefügt",
  "models.hint.openai": "GPT-4o und neuer",
  "models.hint.anthropic": "Claude",
  "models.hint.google": "Gemini",
  "models.hint.openrouter": "Beliebiges Modell, ein Schlüssel",
  "models.hint.mistral": "Mistral",
  "models.hint.groq": "Sehr schnelle Inferenz",
  "models.hint.deepseek": "DeepSeek",
  "models.hint.xai": "Grok",
  "models.hint.ollama": "Lokal · kein Schlüssel nötig",
  "models.hint.lmstudio": "Lokal · kein Schlüssel nötig",
  "models.chooseProvider": "Anbieter auswählen",
  "models.chooseProviderDesc":
    "Wähle einen aus, um den Endpunkt einzutragen. Alles andere funktioniert ebenfalls — füge unten eine beliebige OpenAI-kompatible Basis-URL ein.",
  "models.apiBaseUrl": "API-Basis-URL",
  "models.apiBaseUrlHint": "(wird oben für dich ausgefüllt)",
  "models.apiKey": "API-Schlüssel",
  "models.showKey": "API-Schlüssel anzeigen",
  "models.hideKey": "API-Schlüssel verbergen",
  "models.detectHint":
    "Wähle einen Anbieter oder füge eine API-Basis-URL ein — OrcaChat ermittelt dann, welches Modell aufgerufen wird.",
  "models.errorName": "Bitte gib einen Namen für dieses Modell ein.",
  "models.errorKey": "Bitte gib deinen API-Schlüssel ein.",
  "models.errorProvider":
    "Dieser Anbieter konnte nicht erkannt werden. Wähle einen der Anbieter oben oder füge die API-Basis-URL des Anbieters ein (z. B. https://api.mistral.ai/v1).",
  "models.errorEndpoint":
    "Für diesen Schlüssel konnte kein API-Endpunkt ermittelt werden. Füge die API-Basis-URL des Anbieters ein (z. B. https://api.mistral.ai/v1).",
  "models.errorRejected": "Dieser API-Schlüssel wurde vom Anbieter abgelehnt.",
  "models.errorUnreachable":
    "Der Anbieter war nicht erreichbar, um den Schlüssel zu prüfen. Bitte prüfe deine Verbindung und versuche es erneut.",
  "models.added": "„{name}“ hinzugefügt und ausgewählt.",
  "models.removed": "„{name}“ entfernt.",
  "models.verifying": "Schlüssel wird geprüft…",
  "models.add": "Modell hinzufügen",
  "models.keyHint":
    "Dein Schlüssel wird vor dem Speichern beim Anbieter geprüft. Lokale Endpunkte (Ollama, LM Studio) überspringen die Prüfung.",
  "models.yourModels": "Deine Modelle",
  "models.empty": "Noch keine Modelle hinzugefügt",
  "models.emptyHint":
    "Ohne Modell nutzt du die gemeinsame kostenlose Stufe — 10 Antworten pro Chat. Füge deinen eigenen Schlüssel für unbegrenzte Nutzung hinzu.",
  "models.removeNamed": "{name} entfernen",
  "models.removeAction": "Entfernen",
  "models.removeTitle": "„{name}“ entfernen?",
  "models.removeMessage":
    "Der zugehörige API-Schlüssel wird aus diesem Browser gelöscht. Du fällst zurück auf die gemeinsame kostenlose Stufe. Das kann nicht rückgängig gemacht werden.",
  "models.footer": "API-Schlüssel werden verschlüsselt und nur in diesem Browser gespeichert",

  // ---------- Guide ----------
  "guide.close": "Anleitung schließen",
  "guide.navLabel": "Abschnitte der Anleitung",
  "guide.open": "Anleitung",
  "guide.take": "Anleitung lesen",
  "guide.apiKeyFormat": "Format des API-Schlüssels",
  "guide.freeTier": "Direkt einsatzbereit — kein Schlüssel nötig",
  "guide.ownKey": "Mit deinem eigenen API-Schlüssel",
  "guide.localModels": "Lokale Modelle — vollkommen privat",
  "guide.imageGeneration": "Bildgenerierung — kein Schlüssel nötig",
  "guide.imageCaption": "Bild",
  "guide.imageModel":
    "FLUX.2 [klein] 4B — Open-Weight unter Apache 2.0",
  "guide.imageRegenerate":
    "Neu generieren behält das ursprüngliche Format und die Kodierung bei",
  "guide.imageStorage":
    "Bilder werden wie jede andere Antwort im Chat gespeichert",
  "guide.imageDaily":
    "2 kostenlose Bilder pro Tag, zurückgesetzt um Mitternacht",
  "guide.imageEncoding":
    "JPEG ist der Standard, weil jedes Bild inline in deinem verschlüsselten Verlauf landet — PNG ist um ein Vielfaches größer, behält aber scharfe Kanten und lesbaren Text.",
  "guide.clearAll": "Alles löschen und von vorn beginnen",
  "guide.optionA": "Option A — Nur OrcaChat-Daten entfernen",
  "guide.optionB": "Option B — Vollständiges Browser-Reset",
  "guide.title": "Einrichtungsanleitung",
  "guide.subtitle": "Modell verbinden, Unterstütztes prüfen, neu anfangen",
  "guide.tabSetup": "Einrichtung",
  "guide.tabModels": "Unterstützte Modelle",
  "guide.tabReset": "Daten zurücksetzen",
  "guide.localBadge": "Lokal",
  "guide.recommendedBadge": "Empfohlen",
  "guide.getKey": "Schlüssel holen",
  "guide.ollamaNote":
    "Läuft vollständig lokal — deine Daten verlassen deinen Rechner nie.",
  "guide.ollamaStep1":
    "Lade Ollama von ollama.com/download herunter und installiere es.",
  "guide.ollamaStep2":
    "Öffne ein Terminal und hole ein Modell, z. B. `ollama pull llama3.2` (oder qwen2.5, mistral usw.).",
  "guide.ollamaStep3":
    "Lass die Ollama-App laufen, damit sie auf http://localhost:11434 lauscht.",
  "guide.ollamaStep4":
    "In OrcaChat: Modelle → Hinzufügen → API-URL http://localhost:11434, dann wähle ein beliebiges der geladenen Modelle.",
  "guide.lmStudioNote":
    "Kostenlose Desktop-App, um GGUF-Modelle lokal auszuführen.",
  "guide.lmStudioStep1":
    "Lade LM Studio von lmstudio.ai herunter und installiere es.",
  "guide.lmStudioStep2":
    "Suche im integrierten Katalog nach einem Modell und lade es herunter (z. B. Llama 3, Mistral, Qwen).",
  "guide.lmStudioStep3":
    "Lade das Modell, öffne dann Developer → Local Server und klicke auf Start Server (Standard: http://localhost:1234/v1).",
  "guide.lmStudioStep4":
    "In OrcaChat: Modelle → Hinzufügen → API-URL http://localhost:1234/v1, dann wähle das geladene Modell.",
  "guide.mistralNote": "Starke Modelle mit kostenloser Stufe.",
  "guide.mistralStep1": "Registriere dich auf console.mistral.ai.",
  "guide.mistralStep2": "Gehe zu API Keys → Create new key.",
  "guide.mistralStep3": "Kopiere den Schlüssel und füge ihn in OrcaChat ein.",
  "guide.mistralStep4": "Modelle: Mistral Small / Large, Codestral, Ministral.",
  "guide.openRouterNote":
    "Ein Schlüssel für Hunderte Modelle aus vielen Laboren.",
  "guide.openRouterStep1":
    "Erstelle ein kostenloses Konto auf openrouter.ai (Anmeldung mit Google/GitHub).",
  "guide.openRouterStep2": "Öffne Settings → Keys → Create Key.",
  "guide.openRouterStep3":
    "Kopiere den Schlüssel (beginnt mit sk-or-v1-) und füge ihn in OrcaChat ein.",
  "guide.openRouterStep4":
    "Nutze jedes Modell, auch die kostenlosen mit dem Suffix :free.",
  "guide.hfNote":
    "Kostenlose Inference-API für viele Modelle mit offenen Gewichten.",
  "guide.hfStep1": "Erstelle ein Konto auf huggingface.co.",
  "guide.hfStep2": "Gehe zu Settings → Access Tokens → Create new token.",
  "guide.hfStep3":
    "Wähle die Rolle Read oder Write und kopiere den Schlüssel (beginnt mit hf_).",
  "guide.hfStep4":
    "Füge ihn in OrcaChat ein, um Modelle mit offenen Gewichten zu nutzen (Llama, Mistral, OLMo, EuroLLM…).",
  "guide.dataLocal": "Alle deine Daten bleiben auf diesem Gerät.",
  "guide.dataLocalDesc":
    "Chats, Modelle, Einstellungen und API-Schlüssel werden nur lokal in diesem Browser gespeichert — nichts wird auf einen Server hochgeladen.",
  "guide.freeTierDesc":
    "OrcaChat bringt eine kostenlose Stufe mit (kein Schlüssel nötig) und unterstützt eigene Modelle für unbegrenzte Nutzung.",
  "guide.step1Title": "Anbieter wählen",
  "guide.step1Body":
    "Führe ein Modell auf deinem Rechner aus oder nutze die API eines Cloud-Anbieters.",
  "guide.step2Title": "Schlüssel einfügen",
  "guide.step2Body":
    "OrcaChat prüft ihn beim Anbieter, bevor etwas gespeichert wird.",
  "guide.step3Title": "Auswählen",
  "guide.step3Body":
    "Wähle das Modell oben im Auswahlfeld und starte die Unterhaltung.",
  "guide.localHeading": "Auf deinem eigenen Rechner",
  "guide.localHint":
    "Kein Konto, kein Schlüssel, nichts verlässt dein Gerät. Wähle einen Anbieter, um die Schritte zu sehen.",
  "guide.cloudHeading": "Cloud-Anbieter",
  "guide.cloudHint":
    "Registrieren, Schlüssel anlegen, einfügen. Die meisten haben eine kostenlose Stufe.",
  "guide.otherProvider":
    "Für jeden anderen OpenAI-kompatiblen Anbieter fügst du die API-URL zusammen mit deinem Schlüssel ein. Es funktioniert auch, wenn du einen Modellnamen eingibst (z. B. „EuroLLM“, „OLMo“, „Mistral“).",
  "guide.freeTierLead": "Jeder Chat startet mit",
  "guide.freeTierQuota": "10 Antworten auf der kostenlosen Stufe",
  "guide.freeTierTail":
    ". Kein API-Schlüssel und kein Konto nötig — ein neuer Chat setzt das Kontingent zurück. Füge dein eigenes Modell für unbegrenzte Nutzung hinzu.",
  "guide.ownKeyBody":
    "OrcaChat erkennt den Anbieter automatisch anhand deines Schlüsselpräfix und/oder der API-URL. Diese funktionieren schon mit einem Schlüssel:",
  "guide.anyEndpoint":
    "Jeder andere OpenAI-kompatible Endpunkt (Modellnamen eintippen)",
  "guide.localOllama": "Ollama — jedes Modell über",
  "guide.localLmStudio": "LM Studio — jedes GGUF-Modell über",
  "guide.localPrivacy":
    "Kein Schlüssel, keine Cloud — jede Antwort wird auf deinem Gerät verarbeitet.",
  "guide.imageBodyOpen": "Öffne",
  "guide.imageBodyPick":
    "das Menü neben dem Eingabefeld und wähle",
  "guide.imageBodyTail":
    ", dann beschreibe das gewünschte Bild. Solange der Modus aktiv ist, liegen über dem Eingabefeld zwei Regler: das Seitenverhältnis (quadratisch bis ultrabreit) und die Kodierung.",
  "guide.clearAllBody":
    "Wenn du das Gerät weitergeben möchtest oder einfach als ganz neuer Nutzer starten willst, kannst du jede Spur von OrcaChat löschen. Da alle Daten in diesem Browser liegen, verhält sich die Seite nach einem vollständigen Zurücksetzen genau wie beim ersten Öffnen.",
  "guide.optionABody":
    "Öffne die Browser-Konsole (F12 → Console), füge dies ein und drücke die Eingabetaste. Es entfernt Einstellungen, Schlüssel und Unterhaltungen und lässt den Rest der Seite unberührt:",
  "guide.optionACaption":
    "Löscht Erststart-Zustand, Modelle, Schlüssel und Chatverlauf.",
  "guide.optionBBody":
    "Füge dies ein, um alles zu löschen, was für diese Website gespeichert ist, einschließlich Daten Dritter. Der Browser bittet dich vor dem Löschen um eine Bestätigung:",
  "guide.optionBCaption":
    "Die gründlichste Option — löscht jeden lokalen Speicherschlüssel.",
  "guide.resetOutro":
    "Führe eines der beiden Skripte aus und lade die Seite neu. OrcaChat behandelt dich dann als Erstbesucher und setzt dein Gratis-Kontingent zurück.",
  "guide.footer":
    "Deine API-Schlüssel und Unterhaltungen werden nur lokal in diesem Browser gespeichert.",

  // ---------- Notes ----------
  "notes.openSidebar": "Seitenleiste öffnen",
  "notes.select": "Notiz auswählen",
  "notes.delete": "Notiz löschen",
  "notes.new": "Neue Notiz",
  "notes.untitled": "Notiz ohne Titel",
  "notes.titlePlaceholder": "Notiztitel",
  "notes.bodyPlaceholder": "Zum Schreiben beginnen…",
  "notes.countOne": "1 Notiz · auf diesem Gerät gespeichert",
  "notes.countMany": "{count} Notizen · auf diesem Gerät gespeichert",
  "notes.empty": "Noch keine Notizen. Lege eine an, um zu schreiben.",
  "notes.yourNotes": "Deine Notizen",
  "notes.emptyHint":
    "Notiere Ideen, schnelle Gedanken oder alles, was du behalten möchtest. Markdown wird vollständig unterstützt — Notizen bleiben nur auf diesem Gerät.",
  "notes.createFirst": "Erste Notiz anlegen",
  "notes.deleteNamed": "Notiz {title} löschen",
  "notes.updated": "Aktualisiert {when}",
  "notes.wordsOne": "1 Wort",
  "notes.wordsMany": "{count} Wörter",
  "notes.charactersOne": "1 Zeichen",
  "notes.charactersMany": "{count} Zeichen",
  "notes.savedFormat": "Rich-Text — wird als Markdown + GFM gespeichert",
  "notes.deleteTitle": "Notiz löschen?",
  "notes.deleteMessage":
    "Diese Notiz wird dauerhaft von diesem Gerät entfernt. Das kann nicht rückgängig gemacht werden.",

  // ---------- Rich text editor ----------
  "editor.url": "URL",
  "editor.linkPlaceholder": "https://example.com",
  "editor.imagePlaceholder": "https://example.com/image.png",
  "editor.undo": "Rückgängig",
  "editor.redo": "Wiederholen",
  "editor.bold": "Fett",
  "editor.italic": "Kursiv",
  "editor.strikethrough": "Durchgestrichen",
  "editor.inlineCode": "Inline-Code",
  "editor.codeBlock": "Codeblock",
  "editor.link": "Link",
  "editor.image": "Bild",
  "editor.h1": "Überschrift 1",
  "editor.h2": "Überschrift 2",
  "editor.h3": "Überschrift 3",
  "editor.bulletList": "Aufzählung",
  "editor.numberedList": "Nummerierte Liste",
  "editor.taskList": "Aufgabenliste",
  "editor.quote": "Zitat",
  "editor.divider": "Trennlinie",
  "editor.insert": "Einfügen",

  // ---------- Privacy notice ----------
  "notice.appName": "OrcaChat",
  "notice.badge": "Datenschutz",
  "notice.title": "Wie OrcaChat mit deinen Daten umgeht",
  "notice.intro":
    "Wir stehen für Transparenz. Das geschieht mit deinen Daten, wenn du OrcaChat nutzt.",
  "notice.storage.title": "Lokal zuerst",
  "notice.storage.desc":
    "Deine Chats werden verschlüsselt und über IndexedDB auf deinem Gerät gespeichert. Nichts wird auf unsere Server hochgeladen.",
  "notice.providers.title": "Online-Modellanbieter",
  "notice.providers.desc":
    "Bei Online-Modellen (OpenRouter, OpenAI, Claude usw.) wird deine aktuelle Eingabe an diesen Anbieter gesendet, um eine Antwort zu erzeugen.",
  "notice.tracking.title": "Kein Tracking, keine Analyse",
  "notice.tracking.desc":
    "Wir verwenden weder Tracking-Cookies noch Analyse-Skripte noch irgendeine Form von Verhaltens-Fingerprinting.",
  "notice.collection.title": "Keine Erhebung personenbezogener Daten",
  "notice.collection.desc":
    "Keine E-Mail, keine Telefonnummer, kein Konto nötig. Einstellungen werden nur lokal in deinem Browser gespeichert.",
  "notice.acknowledge":
    "Wenn du fortfährst, bestätigst du diesen Hinweis. Die vollständige Datenschutzerklärung findest du jederzeit in den Einstellungen.",
  "notice.accept": "Akzeptieren",

  // ---------- Document preview ----------
  "doc.open": "Dokumentvorschau öffnen",
  "doc.preview": "Vorschau",
  "doc.resize": "Zum Ändern der Vorschaugröße ziehen",
  "doc.discard": "Änderungen verwerfen",
  "doc.saveAndFinish": "Speichern und Bearbeitung beenden",
  "doc.save": "Speichern",
  "doc.editOnPage": "Dokument in der Seite bearbeiten",
  "doc.edit": "Bearbeiten",
  "doc.download": "Herunterladen",
  "doc.collapse": "Vorschau an den Rand verkleinern",
  "doc.close": "Vorschau schließen",
  "doc.nameHint": "Dateinamen vor dem Speichern bearbeiten",
  "doc.wordUnreadable": "Die Word-Datei konnte nicht gelesen werden",
  "doc.wordOpening": "Word-Dokument wird geöffnet…",
  "doc.linkAddress": "Link-Adresse",
  "doc.textFormatting": "Textformatierung",
  "doc.bold": "Fett (Ctrl+B)",
  "doc.italic": "Kursiv (Ctrl+I)",
  "doc.underline": "Unterstrichen (Ctrl+U)",
  "doc.strikethrough": "Durchgestrichen",
  "doc.bulletList": "Aufzählung",
  "doc.numberedList": "Nummerierte Liste",
  "doc.link": "Link hinzufügen oder bearbeiten",
  "doc.undo": "Rückgängig (Ctrl+Z)",
  "doc.redo": "Wiederholen (Ctrl+Y)",
  "doc.clearFormatting":
    "Formatierung entfernen (setzt eine Überschrift auch auf Text zurück)",
  "doc.fileName": "Dateiname {format}",
  "doc.previewFormat": "{format} ansehen",
  "doc.saveAsPdfHint": "Druckdialog öffnen, dann „Als PDF speichern“ wählen",
  "doc.downloadDocxHint": "Ein Word-Dokument herunterladen",
  "doc.downloadFile": "{name} herunterladen",
  "doc.downloadFormat": "{format} herunterladen",
  "doc.downloadFormatEdited": "{format} mit Ihren Änderungen herunterladen",
  "doc.heading": "Überschrift {level}",
  "doc.createFailed": "Die Datei konnte nicht erstellt werden.",

  // ---------- PDF preview ----------
  "pdf.previous": "Vorherige Seite",
  "pdf.next": "Nächste Seite",
  "pdf.canvasUnsupported": "Canvas wird nicht unterstützt",
  "pdf.renderFailed": "PDF konnte nicht gerendert werden",

  // ---------- Link preview ----------
  "link.remove": "Linkvorschau entfernen",
  "link.open": "Link öffnen",
  "link.unavailable": "Vorschau nicht verfügbar",
  "link.checkSafety": "Prüfen, ob diese Website sicher ist",
  "link.checking": "Wird geprüft…",
  "link.alsoTagged": " · außerdem markiert: {tags}",
  "link.safe": "Keine bekannte Bedrohung gefunden",
  "link.caution": "Mit Vorsicht behandeln",
  "link.unsafe": "Als unsicher bekannt — nicht öffnen",
  "link.unknown": "Sicherheit konnte nicht ermittelt werden",

  // ---------- Selection toolbar ----------
  "selection.label": "Aktionen für die Auswahl",
  "selection.copy": "Auswahl kopieren",
  "selection.search": "Suchen",
  "selection.searchSoon": "Suchen — bald verfügbar",
  "selection.readAloud": "Vorlesen",
  "selection.stop": "Stopp",
  "selection.stopReading": "Vorlesen beenden",

  // ---------- Web search ----------
  "sources.heading": "Quellen",
  "sources.referenced": "Die KI hat {count} Websites referenziert",
  "sports.dismiss": "Anzeigetafel schließen",
  "sports.home": "Heim",
  "sports.away": "Gast",
  "sports.live": "LIVE",
  "sports.inProgress": "Läuft",
  "sports.matchCenter": "Spielzentrale",
  "sports.poweredBy": "Bereitgestellt von",
  "sports.vs": "vs",

  // ---------- Code blocks / markdown ----------
  "code.copy": "Kopieren",
  "code.copied": "Kopiert",
  "code.sandboxTitle": "Code-Sandbox",
  "code.output": "Ausgabe",
  "code.run": "Ausführen",
  "code.running": "Wird ausgeführt…",
  "code.noOutput": "(keine Ausgabe)",
} as const;
