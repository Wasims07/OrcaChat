/**
 * Русский словарь интерфейса OrcaChat.
 * Контракт и источник типов — `en.ts`: ключи здесь должны совпадать с en.ts
 * один в один. Ключи не переименовываются, не удаляются и не добавляются —
 * переводится только значение.
 * Плейсхолдеры вида {version} сохраняются без изменений.
 */
export const ru = {
  // ---------- Общее ----------
  "common.cancel": "Отмена",
  "common.clear": "Очистить",
  "common.close": "Закрыть",
  "common.save": "Сохранить",
  "common.delete": "Удалить",
  "common.copy": "Копировать",
  "common.copied": "Скопировано",
  "common.add": "Добавить",
  "common.edit": "Изменить",
  "common.view": "Просмотр",
  "common.preview": "Предпросмотр",
  "common.download": "Скачать",
  "common.loading": "Загрузка…",
  "common.loadingPreview": "Загрузка предпросмотра…",
  "common.loadingPdf": "Загрузка PDF…",
  "common.loadingContent": "Загрузка содержимого…",
  "common.retry": "Повторить",
  "common.dismiss": "Скрыть",
  "common.saving": "Сохранение",
  "common.saved": "Сохранено",
  "common.apply": "Применить",
  "common.file": "Файл",
  "common.document": "Документ",
  "common.readFailed": "Не удалось прочитать файл",
  "common.previewFailed": "Не удалось создать предпросмотр",
  "common.sheetFailed": "Не удалось загрузить лист",
  "common.previewUnavailable":
    "Предпросмотр этого типа файлов недоступен. Скачайте файл, чтобы открыть его локально.",
  "common.truncated": "... (предпросмотр обрезан)",

  // ---------- Настройки: оболочка ----------
  "settings.close": "Закрыть настройки",
  "settings.navLabel": "Разделы настроек",
  "settings.version": "Версия {version}",
  "settings.appName": "OrcaChat",
  "settings.subtitle": "Настройки хранятся только на этом устройстве",
  "settings.tab.general": "Общие",
  "settings.tab.data": "Данные и конфиденциальность",
  "settings.tab.about": "О программе",
  "settings.railHint":
    "Чаты удаляются автоматически после 7 дней без активности. Закреплённые и архивные чаты сохраняются.",
  "settings.back": "Назад",

  // ---------- Настройки: профиль ----------
  "settings.profile.title": "Профиль",
  "settings.profile.description": "Как вас видят в этом приложении.",
  "settings.profile.displayName": "Отображаемое имя",
  "settings.profile.displayNameDesc": "Показывается под вашим профилем в боковой панели.",
  "settings.profile.namePlaceholder": "Ваше имя",
  "settings.profile.language": "Язык",
  "settings.saveChanges": "Сохранить изменения",
  "settings.saved": "Сохранено",

  // ---------- Настройки: внешний вид ----------
  "settings.appearance.title": "Внешний вид",
  "settings.appearance.description": "Выберите оформление OrcaChat.",
  "settings.appearance.theme": "Тема",
  "settings.appearance.themeDesc": "Применяется сразу и сохраняется на этом устройстве.",
  "settings.appearance.themeLabel": "Тема",

  // ---------- Настройки: тема ----------
  "settings.theme.dark": "Тёмная",
  "settings.theme.light": "Светлая",
  "settings.theme.system": "System",

  // ---------- Настройки: о программе ----------
  "settings.about.tagline":
    "Современная платформа чата с ИИ, созданная с приоритетом приватности и скорости.",

  // ---------- Настройки: приватность ----------
  "settings.privacy.title": "Приватность и согласие",
  "settings.privacy.description":
    "Никаких cookies для отслеживания, email и телефон мы не собираем.",
  "settings.privacy.consentStatus": "Статус согласия",
  "settings.privacy.accepted": "Принято {date}",
  "settings.privacy.notAccepted": "Вы ещё не приняли уведомление о конфиденциальности.",
  "settings.privacy.review": "Просмотреть",
  "settings.privacy.revoke": "Отозвать",

  // ---------- Настройки: возможности ----------
  "settings.capabilities.title": "Возможности",
  "settings.capabilities.description": "Что умеет эта сборка.",
  "settings.capabilities.multiProvider.title": "Поддержка нескольких провайдеров",
  "settings.capabilities.multiProvider.description":
    "Подключите OpenAI, Anthropic, Gemini и другие. Используйте свой API-ключ или начните на бесплатном тарифе.",
  "settings.capabilities.privacy.title": "Приватность в основе архитектуры",
  "settings.capabilities.privacy.description":
    "Ваши переписки остаются на вашем устройстве. Без аккаунтов, отслеживания и истории на сервере.",
  "settings.capabilities.search.title": "Встроенный веб-поиск",
  "settings.capabilities.search.description":
    "Ответы в реальном времени с нумерованными источниками, а также режим глубокого исследования, который читает страницы целиком.",
  "settings.capabilities.files.title": "Анализ файлов и документов",
  "settings.capabilities.files.description":
    "Загружайте PDF, таблицы и изображения или создайте готовый документ по запросу.",
  "settings.capabilities.extensible.title": "Открытость и расширяемость",
  "settings.capabilities.extensible.description":
    "Можно развернуть на своём сервере, менять тему и расширять под свои задачи.",

  // ---------- Настройки: правовая информация ----------
  "settings.legal.title": "Правовая информация",
  "settings.legal.description": "Полный текст условий и политики конфиденциальности.",
  "settings.legal.terms": "Условия использования",
  "settings.legal.termsDesc": "Действуют с сентября 2026 г.",
  "settings.legal.privacyPolicy": "Политика конфиденциальности",
  "settings.legal.privacyPolicyDesc": "Что хранится на вашем устройстве и как долго.",

  "terms.title": "Условия использования",
  "terms.effectiveDate": "Дата вступления в силу: сентябрь 2026 г.",
  "terms.agreement": "1. Согласие с условиями",
  "terms.agreement.body":
    "Используя OrcaChat («Сервис»), вы соглашаетесь с настоящими Условиями использования. Если вы не согласны, вы не можете пользоваться Сервисом.",
  "terms.service": "2. Описание сервиса",
  "terms.service.body":
    "OrcaChat — чат-платформа на базе ИИ, которая подключает пользователей к сторонним поставщикам языковых моделей. Сервис выступает интерфейсом: он сам не генерирует ответы ИИ. Все переписки хранятся локально на вашем устройстве и не сохраняются на наших серверах.",
  "terms.responsibilities": "3. Обязанности пользователя",
  "terms.responsibilities.intro": "Вы единолично несете ответственность за:",
  "terms.responsibilities.keys": "Сохранение конфиденциальности ваших API-ключей, если это применимо.",
  "terms.responsibilities.content": "Весь контент, который вы отправляете через Сервис.",
  "terms.responsibilities.laws":
    "Соответствие вашего использования применимому закону и правилам допустимого использования каждого стороннего провайдера, к которому вы подключаетесь.",
  "terms.acceptableUse": "4. Допустимое использование",
  "terms.acceptableUse.body":
    "Вы соглашаетесь не использовать Сервис для создания или распространения незаконного, вредоносного, мошеннического или нарушающего права контента. Вам не следует пытаться нарушить работу Сервиса, перегрузить его или обойти его технические ограничения.",
  "terms.providers": "5. Сторонние провайдеры",
  "terms.providers.body":
    "Ответы ИИ-моделей предоставляются независимыми сторонними сервисами (например, OpenAI, Anthropic, Google). Их использование регулируется соответствующими условиями и политиками конфиденциальности этих провайдеров. OrcaChat не контролирует, не одобряет и не гарантирует точность ответов сторонних провайдеров.",
  "terms.ip": "6. Интеллектуальная собственность",
  "terms.ip.body":
    "Все права на код, дизайн и оформление Сервиса сохраняются за правообладателями. Вы полностью владеете любым контентом, созданным вами с помощью Сервиса.",
  "terms.disclaimer": "7. Отказ от гарантий",
  "terms.disclaimer.body":
    "Сервис предоставляется «как есть» и «по мере доступности» без каких-либо гарантий. Сгенерированные ИИ ответы могут быть неточными или неполными и не должны восприниматься как профессиональная консультация.",
  "terms.liability": "8. Ограничение ответственности",
  "terms.liability.body":
    "В максимально допустимой законом степени OrcaChat не несёт ответственности за косвенные, случайные, особые или последующие убытки, возникшие в связи с использованием Сервиса.",
  "terms.modifications": "9. Изменение условий",
  "terms.modifications.body":
    "Мы оставляем за собой право обновлять эти условия в любой момент. Существенные изменения отражаются в Сервисе. Продолжение использования после вступления изменений в силу означает их принятие.",
  "terms.contact": "10. Контакты",
  "terms.contact.body":
    "Вопросы об этих условиях направляйте через раздел «{settings}» в приложении.",

  "privacy.title": "Политика конфиденциальности",
  "privacy.effectiveDate": "Дата вступления в силу: сентябрь 2026 г.",
  "privacy.overview": "Обзор",
  "privacy.overview.body":
    "OrcaChat создан с приватностью как основополагающим принципом. Эта политика объясняет, какие немногочисленные данные обрабатывает Сервис и как они защищены.",
  "privacy.notCollected": "Какие данные мы не собираем",
  "privacy.notCollected.intro": "Мы не собираем, не храним и не получаем доступ к:",
  "privacy.notCollected.conversations": "Ваши переписки или история чатов.",
  "privacy.notCollected.credentials": "Учётные данные, адреса email или номера телефонов.",
  "privacy.notCollected.behaviour":
    "Поведение при использовании, отпечатки устройств или профили аналитики.",
  "privacy.storedLocally": "Данные, хранящиеся локально на вашем устройстве",
  "privacy.storedLocally.body":
    "Все данные чатов, настройки и предпочтения хранятся исключительно в локальном хранилище браузера (IndexedDB) и зашифрованы при хранении. Эти данные не покидают ваше устройство, если вы явно не экспортируете их.",
  "privacy.thirdParty": "Данные, обрабатываемые сторонними провайдерами",
  "privacy.thirdParty.body":
    "Когда вы отправляете сообщение, ваш запрос передаётся выбранному вами провайдеру ИИ-моделей (например, OpenAI, Anthropic, Google). Эти провайдеры обрабатывают входные данные, чтобы сформировать ответ. Мы не контролируем, как провайдеры обращаются с данными после обработки. Подробности смотрите в политике конфиденциальности каждого провайдера.",
  "privacy.serverSide": "Серверные данные",
  "privacy.serverSide.body":
    "Для работы API Сервис может временно обрабатывать в памяти метаданные запроса (например, идентификаторы ограничения частоты, временные метки). Эти данные эфемерны, не сохраняются и удаляются после завершения запроса.",
  "privacy.cookies": "Cookies и отслеживание",
  "privacy.cookies.body":
    "OrcaChat не использует cookies для отслеживания, аналитические скрипты и рекламные технологии. Сервис не устанавливает сторонние cookies.",
  "privacy.retention": "Хранение и удаление данных",
  "privacy.retention.body":
    "Все данные остаются на вашем устройстве и никогда не передаются нам. Чаты без активности дольше 7 дней автоматически удаляются с этого устройства; открытие чата или новое сообщение в нём перезапускает семидневный срок. Закреплённые и архивные чаты от этого освобождены и хранятся, пока вы не удалите их сами. Очистка выполняется, пока приложение открыто, поэтому данные на устройстве, которое вы давно не открывали, могут остаться на диске до следующего запуска приложения. Вы также можете в любой момент очистить всю историю в разделе «{settings}» → {clearHistory}. Это действие выполняется сразу и необратимо.",
  "privacy.rights": "Ваши права",
  "privacy.rights.intro":
    "В зависимости от юрисдикции у вас могут быть права согласно законам о защите данных, например GDPR (ЕС/ЕЭЗ) или CCPA/CPRA (Калифорния). Поскольку мы не собираем и не храним ваши персональные данные, эти права реализуются непосредственно в приложении:",
  "privacy.rights.access": "Доступ и переносимость",
  "privacy.rights.accessBody": "экспортируйте данные в любой момент из раздела «{settings}».",
  "privacy.rights.erasure": "Удаление данных",
  "privacy.rights.erasureBody":
    "удалите все данные мгновенно в разделе «{settings}» → {clearHistory}.",
  "privacy.rights.rectification": "Исправление данных",
  "privacy.rights.rectificationBody": "измените имя профиля прямо в разделе «{settings}».",
  "privacy.children": "Конфиденциальность детей",
  "privacy.children.body":
    "OrcaChat не предназначен для лиц младше 13 лет (или возраста цифрового согласия, применимого в вашей юрисдикции). Мы сознательно не собираем данные детей.",
  "privacy.changes": "Изменения в этой политике",
  "privacy.changes.body":
    "Мы можем периодически обновлять эту Политику конфиденциальности. Существенные изменения отражаются в Сервисе. Продолжение использования после вступления изменений в силу означает их принятие.",
  "privacy.contact": "Контакты",
  "privacy.contact.body":
    "Вопросы о конфиденциальности направляйте через раздел «{settings}» в приложении.",

  // ---------- Настройки: хранение ----------
  "settings.retention.title": "Хранение",
  "settings.retention.description": "Сколько переписки хранится на этом устройстве.",
  "settings.retention.auto": "Автоматическая очистка",
  "settings.retention.autoDesc":
    "Чаты без активности дольше 7 дней удаляются автоматически, чтобы освободить место. Открытие чата или новое сообщение сбрасывает таймер.",
  "settings.retention.exempt": "Защищены от очистки",
  "settings.retention.exemptDesc":
    "Закреплённые и архивные чаты никогда не удаляются автоматически. Очистите всю историю ниже, если хотите избавиться и от них.",

  // ---------- Настройки: ваши данные ----------
  "settings.data.title": "Ваши данные",
  "settings.data.description": "Всё хранится локально в этом браузере.",
  "settings.data.clearTitle": "Очистить историю чатов",
  "settings.data.clearMessage":
    "Удалить всю историю чатов? Это действие нельзя отменить.",
  "settings.data.openChat": "Открыть чат",
  "settings.data.unarchive": "Вернуть из архива",
  "settings.data.archivedChats": "Архивные чаты",
  "settings.data.deleteAllTitle": "Удалить все переписки",
  "settings.data.deleteAllBody":
    "Навсегда удаляет с этого устройства все сохранённые переписки, включая архивные и закреплённые чаты. Отменить это нельзя.",
  "settings.data.clearAll": "Очистить всю историю",

  // ---------- Настройки: архивные чаты ----------
  "settings.archived.countOne":
    "Архивирован {count} чат. Архивные чаты не удаляются автоматически через 7 дней.",
  "settings.archived.countMany":
    "Архивировано {count} чатов. Архивные чаты не удаляются автоматически через 7 дней.",
  "settings.archived.empty": "Ничего не архивировано",
  "settings.archived.emptyHint":
    "Архивированные вами чаты появляются здесь, не показываются в боковой панели и никогда не удаляются автоматически.",
  "settings.archived.chatNoun": "чат",
  "settings.archived.unarchiveLabel": "Вернуть из архива: {title}",
  "settings.archived.deleteLabel": "Удалить: {title}",

  // ---------- Настройки: время ----------
  "settings.time.justNow": "Только что",
  "settings.time.minutesAgo": "{minutes} мин. назад",
  "settings.time.hoursAgo": "{hours} ч. назад",

  // ---------- Боковая панель ----------
  "sidebar.close": "Закрыть боковую панель",
  "sidebar.newChat": "Новый чат",
  "sidebar.notes": "Заметки",
  "sidebar.settings": "Настройки",
  "sidebar.openSettings": "Открыть настройки",
  "sidebar.workspace": "Рабочая область",
  "sidebar.tagline": "Чат с ИИ, уважающий приватность",

  // ---------- История чатов ----------
  "history.title": "История чатов",
  "history.pinned": "Закреплённые",
  "history.today": "Сегодня",
  "history.empty": "Чатов пока нет",
  "history.emptyHint": "Начните новый чат",
  "history.options": "Параметры чата",
  "history.rename": "Переименовать",
  "history.delete": "Удалить",
  "history.deleteTitle": "Удалить чат",
  "history.deleteMessage":
    "Удалить «{title}»? Это действие нельзя отменить.",
  "history.chats": "Чаты",
  "history.pinChat": "Закрепить чат",
  "history.unpin": "Открепить",
  "history.archive": "В архив",

  // ---------- Поиск по чатам ----------
  "search.allMessages": "Поиск по всем сообщениям",
  "search.clear": "Очистить поиск",
  "search.noMatches": "Ничего не найдено",
  "search.tryDifferent": "Попробуйте другое слово или фразу",
  "search.results": "Результаты",

  // ---------- Сообщение ----------
  "message.copy": "Копировать сообщение",
  "message.edit": "Изменить сообщение",
  "message.regenerate": "Сгенерировать заново",
  "message.websites": "Открыть сайты-источники",
  "message.continue": "Продолжить",
  "message.downloadImage": "Скачать изображение",
  "message.loadingContent": "Загрузка содержимого…",
  "message.thinking": "Думаю…",
  "message.websitesLabel": "Сайты",
  "message.imageFailed": "Не удалось отобразить это изображение.",
  "message.previewAttachment": "Предпросмотр: {name}",
  "message.error": "⚠️ **Ошибка:**",
  "message.imageError":
    "Не удалось создать изображение. Попробуйте ещё раз.",
  "message.imageUnreachable":
    "Не удалось связаться с сервером, чтобы создать изображение.",

  // ---------- Поле ввода ----------
  "composer.loadingPreview": "Загрузка предпросмотра…",
  "composer.processingFiles": "Обработка файлов…",
  "composer.resize": "Изменить ширину окна чата",
  "composer.scrollLatest": "Перейти к последнему сообщению",
  "composer.listening": "Прослушивание…",
  "composer.aspectRatio": "Соотношение сторон изображения",
  "composer.imageFormat": "Формат изображения",
  "composer.jpegHint": "JPEG Much меньше; PNG сохраняет чёткие края и текст",
  "composer.add": "Добавить",
  "composer.addFiles": "Добавить файлы",
  "composer.addFilesHint": "Добавить файлы или фото (Ctrl+U)",
  "composer.voiceLanguage": "Язык голосового ввода",
  "composer.stop": "Остановить генерацию",
  "composer.send": "Отправить",
  "composer.modeImage": "Изображение",
  "composer.modeDeepSearch": "Глубокий поиск",
  "composer.modeDocument": "Документ",
  "composer.turnOff": "Отключить: {mode}",
  "composer.imageOn": "Режим изображений включён — щёлкните, чтобы отключить",
  "composer.imageOff": "Следующее сообщение создаст изображение",
  "composer.deepSearchOn":
    "Глубокий поиск включён — щёлкните, чтобы отключить",
  "composer.documentOn":
    "Режим документов включён — щёлкните, чтобы отключить",
  "composer.documentOff":
    "Следующее сообщение создаст документ, который можно скачать в формате PDF или DOCX",
  "composer.websitesOn":
    "Сайты включены — поиск в интернете в реальном времени (щёлкните, чтобы отключить)",
  "composer.websitesOff":
    "Сайты отключены — поиск в интернете в реальном времени (щёлкните, чтобы включить)",
  "composer.websitesOnLabel": "Сайты (вкл.)",
  "composer.websitesOffLabel": "Сайты (выкл.)",
  "composer.voiceLanguageLabel": "Язык голосового ввода",
  "composer.startVoice": "Голосовой ввод",
  "composer.stopVoice": "Остановить голосовой ввод",
  "composer.collapseWidth": "Свернуть до компактной ширины",
  "composer.expandWidth": "Развернуть на всю ширину",
  "composer.queued":
    "В очереди — будет отправлено, как только текущий ответ завершится",
  "composer.dropFiles": "Перетащите сюда свои файлы",
  "composer.maxFileSize": "Не более 1 ГБ на файл",
  "composer.fileTooLarge": "⚠️ {names} превышает лимит в 100 МБ",
  "composer.freeLimitBanner":
    "Вы исчерпали 10 бесплатных ответов в этом чате. Начните новый чат, чтобы получить новую порцию.",
  "composer.linkBlockedTitle": "С этим я помочь не могу.",
  "composer.linkBlockedDesc":
    "Эта ссылка была удалена из вашего сообщения и ни разу не загружалась и не проверялась.",
  "composer.describeImage": "Опишите изображение, которое нужно создать",
  "composer.quotaLeft": "Сегодня осталось {remaining} из {limit}",
  "composer.quotaExhausted":
    "Дневной лимит исчерпан — сброс в полночь",
  "composer.placeholderImage": "Опишите изображение, которое нужно создать...",
  "composer.placeholderResearch":
    "Задайте вопрос для глубокого изучения темы...",
  "composer.placeholderDocument":
    "Опишите документ, который нужно написать, например «резюме на позицию аналитика данных»…",
  "composer.placeholderFiles": "Спросите о прикреплённом файле...",
  "composer.placeholderDefault": "Спросите что угодно...",
  "composer.voiceUnsupported":
    "Голосовой ввод здесь не поддерживается (попробуйте Chrome или Edge)",
  "composer.micInsecure":
    "Микрофон заблокирован, потому что эта страница работает не по https:// и не на localhost. Откройте приложение на localhost, чтобы использовать голосовой ввод.",
  "composer.micDenied":
    "Доступ к микрофону запрещён. Разрешите доступ в адресной строке и попробуйте снова.",
  "composer.imageNoPreview":
    "📷 Файл изображения (предпросмотр недоступен)",
  "composer.fileReadError": "❌ Ошибка чтения файла",
  "composer.unknownType": "Неизвестно",
  "composer.noContent": "Нет содержимого для предпросмотра",
  "composer.imagePreviewFooter": "🖼️ Предпросмотр изображения",
  "composer.textPreviewFooter":
    "📄 Предпросмотр текста (первые 5000 символов)",

  // ---------- Новый чат ----------
  "newChat.title": "Чем я могу помочь?",
  "newChat.subtitle":
    "Два общих пула моделей на старте — или подключите свой ключ от любого провайдера.",
  "newChat.badgeResearch": "Глубокий поиск читает страницы целиком",
  "newChat.badgeDocuments": "Документы экспортируются в PDF и DOCX",
  "newChat.badgeEngines": "8 поисковых систем, 0 ключей",

  // ---------- Переписка ----------
  "chat.freeLimitMessage":
    "Вы исчерпали 10 бесплатных ответов в этом чате. Начните новый чат или добавьте свою модель, чтобы продолжить.",
  "chat.failedResponse": "Не удалось получить ответ ИИ",
  "chat.connectFailed":
    "Не удалось связаться с сервисом ИИ. Попробуйте ещё раз.",
  "chat.continueFailed": "Не удалось продолжить генерацию",
  "chat.regenerateFailed": "Не удалось сгенерировать ответ заново",
  "chat.regenerateFailedRetry":
    "Не удалось сгенерировать ответ заново. Попробуйте ещё раз.",
  "chat.filesOnly": "Пожалуйста, проанализируйте прикреплённые файлы:",
  "chat.generatingImage": "Создаём изображение…",
  "chat.researching": "Ищем источники…",
  "chat.pdfNoText": "В этом PDF нет извлекаемого текста.",
  "chat.fileNoText": "В этом файле не найдено извлекаемого текста.",

  // ---------- Выбор модели ----------
  "model.select": "Выберите модель",
  "model.searchPlaceholder": "Поиск моделей или вставьте provider/model id…",
  "model.close": "Закрыть выбор модели",
  "model.noMatches": "Подходящих моделей нет",
  "model.baseModel": "Базовая модель",
  "model.noMatchesHint":
    "Попробуйте другое название или добавьте свой ключ.",
  "model.addKey": "Добавить свой ключ",
  "model.emptyHint":
    "Добавьте свой ключ ниже, чтобы использовать собственные модели — OpenAI, Anthropic, Gemini, Ollama и другие.",
  "model.hint.orcaO":
    "Бесплатно · OpenRouter · сам выбирает самую быструю исправную модель",
  "model.hint.orcaG":
    "Groq · сам выбирает самую быструю исправную модель",

  // ---------- Управление моделями ----------
  "models.close": "Закрыть управление моделями",
  "models.namePlaceholder": "например, Мой ассистент, GPT-5, Llama 3",
  "models.baseUrlPlaceholder": "https://api.mistral.ai/v1",
  "models.keyPlaceholder": "Вставьте API-ключ",
  "models.paste": "Вставить из буфера обмена",
  "models.pasteKey": "Вставить API-ключ из буфера обмена",
  "models.remove": "Удалить модель",
  "models.title": "Модели",
  "models.subtitle": "Подключите провайдера со своим API-ключом",
  "models.countAdded": "добавлено: {count}",
  "models.hint.openai": "GPT-4o и новее",
  "models.hint.anthropic": "Claude",
  "models.hint.google": "Gemini",
  "models.hint.openrouter": "Любая модель, один ключ",
  "models.hint.mistral": "Mistral",
  "models.hint.groq": "Очень быстрый вывод",
  "models.hint.deepseek": "DeepSeek",
  "models.hint.xai": "Grok",
  "models.hint.ollama": "Локально · ключ не нужен",
  "models.hint.lmstudio": "Локально · ключ не нужен",
  "models.chooseProvider": "Выберите провайдера",
  "models.chooseProviderDesc":
    "Выберите одного, чтобы подставить адрес. Всё остальное тоже работает — вставьте любую OpenAI-совместимую базовую ссылку ниже.",
  "models.apiBaseUrl": "Базовый URL API",
  "models.apiBaseUrlHint": "(подставляется выше)",
  "models.apiKey": "API-ключ",
  "models.showKey": "Показать API-ключ",
  "models.hideKey": "Скрыть API-ключ",
  "models.detectHint":
    "Выберите провайдера или вставьте базовый URL API — OrcaChat определит, какую модель вызывать.",
  "models.errorName": "Введите название этой модели.",
  "models.errorKey": "Введите ваш API-ключ.",
  "models.errorProvider":
    "Не удалось определить провайдера. Выберите одного из списка выше или вставьте базовый URL API провайдера (например, https://api.mistral.ai/v1).",
  "models.errorEndpoint":
    "Не удалось определить конечную точку API для этого ключа. Вставьте базовый URL API провайдера (например, https://api.mistral.ai/v1).",
  "models.errorRejected": "Этот API-ключ отклонён провайдером.",
  "models.errorUnreachable":
    "Не удалось связаться с провайдером для проверки ключа. Проверьте подключение и попробуйте снова.",
  "models.added": "Модель «{name}» добавлена и выбрана.",
  "models.removed": "Модель «{name}» удалена.",
  "models.verifying": "Проверяем ключ…",
  "models.add": "Добавить модель",
  "models.keyHint":
    "Ключ проверяется у провайдера до сохранения. Локальные конечные точки (Ollama, LM Studio) проверку пропускают.",
  "models.yourModels": "Ваши модели",
  "models.empty": "Пока нет добавленных моделей",
  "models.emptyHint":
    "Без модели доступен общий бесплатный тариф — 10 ответов на чат. Добавьте свой ключ для использования без ограничений.",
  "models.removeNamed": "Удалить {name}",
  "models.removeAction": "Удалить",
  "models.removeTitle": "Удалить «{name}»?",
  "models.removeMessage":
    "Её API-ключ будет удалён из этого браузера, и вы вернётесь к общему бесплатному тарифу. Отменить это нельзя.",
  "models.footer": "API-ключи шифруются и хранятся только в этом браузере",

  // ---------- Руководство ----------
  "guide.close": "Закрыть руководство",
  "guide.navLabel": "Разделы руководства",
  "guide.open": "Руководство",
  "guide.take": "Открыть руководство",
  "guide.apiKeyFormat": "Формат API-ключа",
  "guide.freeTier": "Из коробки — ключ не нужен",
  "guide.ownKey": "Со своим API-ключом",
  "guide.localModels": "Локальные модели — полностью приватные",
  "guide.imageGeneration": "Генерация изображений — ключ не нужен",
  "guide.imageCaption": "Изображение",
  "guide.imageModel": "FLUX.2 [klein] 4B — открытые веса, лицензия Apache 2.0",
  "guide.imageRegenerate": "Повторная генерация сохраняет форму и кодирование оригинала",
  "guide.imageStorage": "Изображения хранятся в чате как любой другой ответ",
  "guide.imageDaily": "2 бесплатных изображения в день, лимит обнуляется в полночь",
  "guide.imageEncoding":
    "По умолчанию используется JPEG, потому что каждое изображение хранится прямо в зашифрованной истории, — PNG в несколько раз больше, но сохраняет чёткие края и читаемый текст.",
  "guide.clearAll": "Очистить всё, чтобы начать с нуля",
  "guide.optionA": "Вариант А — удалить только данные OrcaChat",
  "guide.optionB": "Вариант Б — полный сброс браузера",
  "guide.title": "Руководство по настройке",
  "guide.subtitle": "Подключите модель, проверьте поддержку и начните с чистого листа",
  "guide.tabSetup": "Настройка",
  "guide.tabModels": "Поддерживаемые модели",
  "guide.tabReset": "Сброс данных",
  "guide.localBadge": "Локально",
  "guide.recommendedBadge": "Рекомендуем",
  "guide.getKey": "Получить ключ",
  "guide.ollamaNote": "Работает полностью локально — ваши данные не покидают компьютер.",
  "guide.ollamaStep1": "Скачайте и установите Ollama с ollama.com/download.",
  "guide.ollamaStep2":
    "Откройте терминал и загрузите модель, например `ollama pull llama3.2` (или qwen2.5, mistral и другие).",
  "guide.ollamaStep3":
    "Не закрывайте приложение Ollama, чтобы оно слушало http://localhost:11434.",
  "guide.ollamaStep4":
    "В OrcaChat: Модели → Добавить → API URL http://localhost:11434, затем выберите любую загруженную модель.",
  "guide.lmStudioNote": "Бесплатное приложение для ПК, запускающее модели GGUF локально.",
  "guide.lmStudioStep1": "Скачайте и установите LM Studio с lmstudio.ai.",
  "guide.lmStudioStep2":
    "Найдите и скачайте модель во встроенном каталоге (например, Llama 3, Mistral, Qwen).",
  "guide.lmStudioStep3":
    "Загрузите модель, затем откройте Developer → Local Server и нажмите Start Server (по умолчанию http://localhost:1234/v1).",
  "guide.lmStudioStep4":
    "В OrcaChat: Модели → Добавить → API URL http://localhost:1234/v1, затем выберите загруженную модель.",
  "guide.mistralNote": "Сильные модели с бесплатным тарифом.",
  "guide.mistralStep1": "Зарегистрируйтесь на console.mistral.ai.",
  "guide.mistralStep2": "Откройте API Keys → Create new key.",
  "guide.mistralStep3": "Скопируйте ключ и вставьте его в OrcaChat.",
  "guide.mistralStep4": "Модели: Mistral Small / Large, Codestral, Ministral.",
  "guide.openRouterNote": "Один ключ к сотням моделей от разных лабораторий.",
  "guide.openRouterStep1":
    "Создайте бесплатный аккаунт на openrouter.ai (вход через Google/GitHub).",
  "guide.openRouterStep2": "Откройте Settings → Keys → Create Key.",
  "guide.openRouterStep3":
    "Скопируйте ключ (начинается с sk-or-v1-) и вставьте его в OrcaChat.",
  "guide.openRouterStep4":
    "Используйте любую модель, включая бесплатные с суффиксом :free.",
  "guide.hfNote": "Бесплатный Inference API для многих моделей с открытыми весами.",
  "guide.hfStep1": "Создайте аккаунт на huggingface.co.",
  "guide.hfStep2": "Откройте Settings → Access Tokens → Create new token.",
  "guide.hfStep3": "Выберите роль Read или Write и скопируйте ключ (начинается с hf_).",
  "guide.hfStep4":
    "Вставьте его в OrcaChat, чтобы использовать модели с открытыми весами (Llama, Mistral, OLMo, EuroLLM…).",
  "guide.dataLocal": "Все ваши данные остаются на этом устройстве.",
  "guide.dataLocalDesc":
    "Чаты, модели, настройки и API-ключи хранятся только локально в этом браузере — на сервер ничего не отправляется.",
  "guide.freeTierDesc":
    "В OrcaChat есть бесплатный тариф (ключ не нужен), а также поддержка собственных моделей без ограничений.",
  "guide.step1Title": "Выберите провайдера",
  "guide.step1Body":
    "Запустите модель на своём компьютере или используйте API облачного провайдера.",
  "guide.step2Title": "Вставьте ключ",
  "guide.step2Body": "OrcaChat проверит его у провайдера, прежде чем что-либо сохранять.",
  "guide.step3Title": "Выберите модель",
  "guide.step3Body": "Выберите модель в списке сверху и начните общение.",
  "guide.localHeading": "На своём компьютере",
  "guide.localHint":
    "Без аккаунта и ключа, ничего не покидает устройство. Выберите провайдера, чтобы увидеть шаги.",
  "guide.cloudHeading": "Облачные провайдеры",
  "guide.cloudHint":
    "Зарегистрируйтесь, создайте ключ и вставьте его. У большинства есть бесплатный тариф.",
  "guide.otherProvider":
    "Для любого другого OpenAI-совместимого провайдера вставьте URL API вместе с ключом. Также сработает, если просто ввести название модели (например, «EuroLLM», «OLMo», «Mistral»).",
  "guide.freeTierLead": "Каждый чат начинается с",
  "guide.freeTierQuota": "10 бесплатных ответов",
  "guide.freeTierTail":
    ". Ключ API и аккаунт не нужны — открытие нового чата обновляет лимит. Добавьте свою модель для использования без ограничений.",
  "guide.ownKeyBody":
    "OrcaChat сам определяет провайдера по префиксу ключа и/или по URL API. Следующие работают только с ключом:",
  "guide.anyEndpoint":
    "Любая другая OpenAI-совместимая конечная точка (введите название модели)",
  "guide.localOllama": "Ollama — любая модель через",
  "guide.localLmStudio": "LM Studio — любая модель GGUF через",
  "guide.localPrivacy":
    "Без ключа и без облака — каждый ответ обрабатывается на вашем устройстве.",
  "guide.imageBodyOpen": "Откройте",
  "guide.imageBodyPick": "меню рядом с полем ввода и выберите",
  "guide.imageBodyTail":
    ", затем опишите нужную картинку. Пока включён этот режим, над полем ввода доступны два элемента управления: соотношение сторон (от квадрата до ультраширокого) и кодирование.",
  "guide.clearAllBody":
    "Если вы хотите передать устройство другому человеку или просто начать как новый пользователь, можно стереть все следы OrcaChat. Поскольку все данные хранятся в этом браузере, полный сброс возвращает сайту поведение, как при первом открытии.",
  "guide.optionABody":
    "Откройте консоль браузера (F12 → Console), вставьте это и нажмите Enter. Это удалит ваши настройки, ключи и переписки, не затрагивая остальной сайт:",
  "guide.optionACaption":
    "Очищает состояние первого запуска, модели, ключи и историю чатов.",
  "guide.optionBBody":
    "Вставьте это, чтобы удалить всё, что сохранено для сайта, включая данные третьих лиц. Перед очисткой браузер попросит подтвердить действие:",
  "guide.optionBCaption":
    "Самый полный вариант — стирает каждый ключ локального хранилища.",
  "guide.resetOutro":
    "После запуска любого из фрагментов перезагрузите страницу. OrcaChat воспримет вас как нового посетителя и сбросит лимит бесплатного тарифа.",
  "guide.footer": "Ваши API-ключи и переписки хранятся только локально в этом браузере.",

  // ---------- Заметки ----------
  "notes.openSidebar": "Открыть боковую панель",
  "notes.select": "Выбрать заметку",
  "notes.delete": "Удалить заметку",
  "notes.new": "Новая заметка",
  "notes.untitled": "Заметка без названия",
  "notes.titlePlaceholder": "Название заметки",
  "notes.bodyPlaceholder": "Начните печатать…",
  "notes.countOne": "1 заметка · сохранено на этом устройстве",
  "notes.countMany": "Заметок: {count} · сохранено на этом устройстве",
  "notes.empty": "Заметок пока нет. Создайте первую, чтобы начать писать.",
  "notes.yourNotes": "Ваши заметки",
  "notes.emptyHint":
    "Записывайте идеи, мимолётные мысли или всё, что хотите сохранить. Markdown поддерживается полностью — заметки хранятся только на этом устройстве.",
  "notes.createFirst": "Создать первую заметку",
  "notes.deleteNamed": "Удалить заметку «{title}»",
  "notes.updated": "Обновлено: {when}",
  "notes.wordsOne": "1 слово",
  "notes.wordsMany": "Слов: {count}",
  "notes.charactersOne": "1 символ",
  "notes.charactersMany": "Символов: {count}",
  "notes.savedFormat": "Форматированный текст — сохраняется в Markdown + GFM",
  "notes.deleteTitle": "Удалить заметку?",
  "notes.deleteMessage":
    "Эта заметка будет навсегда удалена с этого устройства. Отменить это нельзя.",

  // ---------- Редактор форматирования ----------
  "editor.url": "URL",
  "editor.linkPlaceholder": "https://example.com",
  "editor.imagePlaceholder": "https://example.com/image.png",
  "editor.undo": "Отменить",
  "editor.redo": "Вернуть",
  "editor.bold": "Полужирный",
  "editor.italic": "Курсив",
  "editor.strikethrough": "Зачёркнутый",
  "editor.inlineCode": "Код в строке",
  "editor.codeBlock": "Блок кода",
  "editor.link": "Ссылка",
  "editor.image": "Изображение",
  "editor.h1": "Заголовок 1",
  "editor.h2": "Заголовок 2",
  "editor.h3": "Заголовок 3",
  "editor.bulletList": "Маркированный список",
  "editor.numberedList": "Нумерованный список",
  "editor.taskList": "Список задач",
  "editor.quote": "Цитата",
  "editor.divider": "Разделитель",
  "editor.insert": "Вставить",

  // ---------- Уведомление о приватности ----------
  "notice.appName": "OrcaChat",
  "notice.badge": "Конфиденциальность",
  "notice.title": "Как OrcaChat обращается с вашими данными",
  "notice.intro":
    "Мы ценим прозрачность. Вот что происходит с вашими данными, когда вы пользуетесь OrcaChat.",
  "notice.storage.title": "Хранение прежде всего на устройстве",
  "notice.storage.desc":
    "Ваши чаты шифруются и хранятся на устройстве через IndexedDB. На наши серверы ничего не отправляется.",
  "notice.providers.title": "Онлайн-провайдеры моделей",
  "notice.providers.desc":
    "При работе с онлайн-моделями (OpenRouter, OpenAI, Claude и др.) текущий запрос отправляется этому провайдеру для формирования ответа.",
  "notice.tracking.title": "Без трекинга и аналитики",
  "notice.tracking.desc":
    "Мы не используем трекинговые cookie, аналитические скрипты и любые другие формы поведенческой идентификации.",
  "notice.collection.title": "Персональные данные не собираются",
  "notice.collection.desc":
    "Не нужны адрес электронной почты, номер телефона и учётная запись. Настройки хранятся только локально в вашем браузере.",
  "notice.acknowledge":
    "Продолжая, вы подтверждаете, что ознакомились с этим уведомлением. Полную политику конфиденциальности можно открыть в любой момент в настройках.",
  "notice.accept": "Принять",

  // ---------- Предпросмотр документа ----------
  "doc.open": "Открыть предпросмотр документа",
  "doc.preview": "Предпросмотр",
  "doc.resize": "Потяните, чтобы изменить размер предпросмотра",
  "doc.discard": "Отменить ваши изменения",
  "doc.saveAndFinish": "Сохранить и завершить редактирование",
  "doc.save": "Сохранить",
  "doc.editOnPage": "Редактировать документ на странице",
  "doc.edit": "Изменить",
  "doc.download": "Скачать",
  "doc.collapse": "Свернуть предпросмотр вбок",
  "doc.close": "Закрыть предпросмотр",
  "doc.nameHint": "Измените имя файла перед сохранением",
  "doc.wordUnreadable": "Не удалось прочитать файл Word",
  "doc.wordOpening": "Открываем документ Word…",
  "doc.linkAddress": "Адрес ссылки",
  "doc.textFormatting": "Форматирование текста",
  "doc.bold": "Полужирный (Ctrl+B)",
  "doc.italic": "Курсив (Ctrl+I)",
  "doc.underline": "Подчёркнутый (Ctrl+U)",
  "doc.strikethrough": "Зачёркнутый",
  "doc.bulletList": "Маркированный список",
  "doc.numberedList": "Нумерованный список",
  "doc.link": "Добавить или изменить ссылку",
  "doc.undo": "Отменить (Ctrl+Z)",
  "doc.redo": "Вернуть (Ctrl+Y)",
  "doc.clearFormatting": "Очистить форматирование (также превращает заголовок в обычный текст)",
  "doc.fileName": "Имя файла {format}",
  "doc.previewFormat": "Предпросмотр {format}",
  "doc.saveAsPdfHint": "Откройте окно печати, затем выберите «Сохранить как PDF»",
  "doc.downloadDocxHint": "Скачать документ Word",
  "doc.downloadFile": "Скачать {name}",
  "doc.downloadFormat": "Скачать {format}",
  "doc.downloadFormatEdited": "Скачать {format} с вашими изменениями",
  "doc.heading": "Заголовок {level}",
  "doc.createFailed": "Не удалось создать файл.",

  // ---------- Предпросмотр PDF ----------
  "pdf.previous": "Предыдущая страница",
  "pdf.next": "Следующая страница",
  "pdf.canvasUnsupported": "Canvas не поддерживается",
  "pdf.renderFailed": "Не удалось отобразить PDF",

  // ---------- Предпросмотр ссылки ----------
  "link.remove": "Убрать предпросмотр ссылки",
  "link.open": "Открыть ссылку",
  "link.unavailable": "Предпросмотр недоступен",
  "link.checkSafety": "Проверить безопасность сайта",
  "link.checking": "Проверка…",
  "link.alsoTagged": " · также помечено: {tags}",
  "link.safe": "Известных угроз не обнаружено",
  "link.caution": "Обращайтесь с осторожностью",
  "link.unsafe": "Известно, что небезопасно — не открывайте",
  "link.unknown": "Не удалось определить безопасность",

  // ---------- Панель выделения ----------
  "selection.label": "Действия с выделением",
  "selection.copy": "Копировать выделенное",
  "selection.search": "Поиск",
  "selection.searchSoon": "Поиск — скоро",
  "selection.readAloud": "Читать вслух",
  "selection.stop": "Стоп",
  "selection.stopReading": "Остановить чтение",

  // ---------- Веб-поиск ----------
  "sources.heading": "Источники",
  "sources.referenced": "ИИ сослался на {count} сайтов",
  "sports.dismiss": "Скрыть табло",
  "sports.home": "Хозяева",
  "sports.away": "Гости",
  "sports.live": "ПРЯМОЙ ЭФИР",
  "sports.inProgress": "Идёт",
  "sports.matchCenter": "Центр матча",
  "sports.poweredBy": "Работает на",
  "sports.vs": "против",

  // ---------- Блоки кода / Markdown ----------
  "code.copy": "Копировать",
  "code.copied": "Скопировано",
  "code.sandboxTitle": "Песочница кода",
  "code.output": "Вывод",
  "code.run": "Запустить",
  "code.running": "Выполняется…",
  "code.noOutput": "(нет вывода)",
} as const;
