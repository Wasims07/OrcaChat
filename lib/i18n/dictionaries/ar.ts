/**
 * The Arabic dictionary.
 *
 * `en.ts` is the contract and the typings source (`Dictionary` is `typeof en`),
 * so every key here must match one there exactly. Never rename, add or drop a
 * key — translate the values only, and keep every `{placeholder}` untouched.
 */
export const ar = {
  // ---------- Common ----------
  "common.cancel": "إلغاء",
  "common.clear": "مسح",
  "common.close": "إغلاق",
  "common.save": "حفظ",
  "common.delete": "حذف",
  "common.copy": "نسخ",
  "common.copied": "تم النسخ",
  "common.add": "إضافة",
  "common.edit": "تعديل",
  "common.view": "عرض",
  "common.preview": "معاينة",
  "common.download": "تنزيل",
  "common.loading": "جارٍ التحميل…",
  "common.loadingPreview": "جارٍ تحميل المعاينة…",
  "common.loadingPdf": "جارٍ تحميل PDF…",
  "common.loadingContent": "جارٍ تحميل المحتوى…",
  "common.retry": "إعادة المحاولة",
  "common.dismiss": "تجاهل",
  "common.saving": "جارٍ الحفظ",
  "common.saved": "تم الحفظ",
  "common.apply": "تطبيق",
  "common.file": "ملف",
  "common.document": "مستند",
  "common.readFailed": "تعذّرت قراءة الملف",
  "common.previewFailed": "تعذّر إنشاء المعاينة",
  "common.sheetFailed": "تعذّر تحميل الورقة",
  "common.previewUnavailable":
    "المعاينة غير متاحة لهذا النوع من الملفات. نزّله لفتحه على جهازك.",
  "common.truncated": "... (مقتطف من المعاينة)",

  // ---------- Settings: shell ----------
  "settings.close": "إغلاق الإعدادات",
  "settings.navLabel": "أقسام الإعدادات",
  "settings.version": "الإصدار {version}",
  "settings.appName": "OrcaChat",
  "settings.subtitle": "تُحفظ التفضيلات على هذا الجهاز فقط",
  "settings.tab.general": "عام",
  "settings.tab.data": "البيانات والخصوصية",
  "settings.tab.about": "حول التطبيق",
  "settings.railHint":
    "تُحذف المحادثات تلقائيًا بعد 7 أيام من عدم النشاط. أما المحادثات المثبّتة والمؤرشفة فتُحفظ.",
  "settings.back": "رجوع",

  // ---------- Settings: profile ----------
  "settings.profile.title": "الملف الشخصي",
  "settings.profile.description": "كيف تظهر في هذا التطبيق.",
  "settings.profile.displayName": "الاسم الظاهر",
  "settings.profile.displayNameDesc": "يظهر أسفل ملفك الشخصي في الشريط الجانبي.",
  "settings.profile.namePlaceholder": "اسمك",
  "settings.profile.language": "اللغة",
  "settings.saveChanges": "حفظ التغييرات",
  "settings.saved": "تم الحفظ",

  // ---------- Settings: appearance ----------
  "settings.appearance.title": "المظهر",
  "settings.appearance.description": "اختر مظهر OrcaChat الذي يناسبك.",
  "settings.appearance.theme": "السمة",
  "settings.appearance.themeDesc": "تُطبَّق فورًا وتُحفظ على هذا الجهاز.",
  "settings.appearance.themeLabel": "السمة",

  // ---------- Settings: theme ----------
  "settings.theme.dark": "داكن",
  "settings.theme.light": "فاتح",
  "settings.theme.system": "System",

  // ---------- Settings: about ----------
  "settings.about.tagline":
    "منصة محادثة ذكاء اصطناعي حديثة مبنيّة على الخصوصية والأداء.",

  // ---------- Settings: privacy ----------
  "settings.privacy.title": "الخصوصية والموافقة",
  "settings.privacy.description": "لا ملفات ارتباط للتتبع، ولا يُجمع البريد الإلكتروني أو رقم الهاتف.",
  "settings.privacy.consentStatus": "حالة الموافقة",
  "settings.privacy.accepted": "تم القبول في {date}",
  "settings.privacy.notAccepted": "لم توافق بعد على إشعار الخصوصية.",
  "settings.privacy.review": "مراجعة",
  "settings.privacy.revoke": "سحب الموافقة",

  // ---------- Settings: capabilities ----------
  "settings.capabilities.title": "الإمكانات",
  "settings.capabilities.description": "ما يمكن لهذا الإصدار تقديمه.",
  "settings.capabilities.multiProvider.title": "دعم عدة مزوّدين",
  "settings.capabilities.multiProvider.description": "اربط OpenAI وAnthropic وGemini وغيرها. استخدم مفتاح API الخاص بك، أو ابدأ دون تكلفة.",
  "settings.capabilities.privacy.title": "بنية تراعي الخصوصية",
  "settings.capabilities.privacy.description": "محادثاتك تبقى على جهازك. بلا حسابات، ولا تتبّع، ولا سجل على الخادم.",
  "settings.capabilities.search.title": "بحث ويب مدمج",
  "settings.capabilities.search.description": "إجابات فورية بمصادر مرقّمة، إضافةً إلى وضع بحث متعمّق يقرأ الصفحات كاملة.",
  "settings.capabilities.files.title": "تحليل الملفات والمستندات",
  "settings.capabilities.files.description": "ارفع ملفات PDF وجداول البيانات والصور، أو أنشئ مستندًا كاملًا من أمر نصي.",
  "settings.capabilities.extensible.title": "مفتوح وقابل للتوسيع",
  "settings.capabilities.extensible.description": "يمكن استضافته ذاتيًا وتخصيص سماته، ومصمَّم لينمو مع احتياجاتك.",

  // ---------- Settings: legal ----------
  "settings.legal.title": "معلومات قانونية",
  "settings.legal.description": "الشروط الكاملة وسياسة الخصوصية الكاملة.",
  "settings.legal.terms": "شروط الخدمة",
  "settings.legal.termsDesc": "ساري منذ سبتمبر 2026.",
  "settings.legal.privacyPolicy": "سياسة الخصوصية",
  "settings.legal.privacyPolicyDesc": "ما يُخزَّن على جهازك، ولمدة كم.",

  "terms.title": "شروط الخدمة",
  "terms.effectiveDate": "تاريخ السريان: سبتمبر 2026",
  "terms.agreement": "1. الموافقة على الشروط",
  "terms.agreement.body":
    "باستخدامك OrcaChat (\"الخدمة\") أو الوصول إليه، فإنك توافق على الالتزام بهذه الشروط. وإذا لم توافق عليها، فلا يجوز لك استخدام الخدمة.",
  "terms.service": "2. وصف الخدمة",
  "terms.service.body":
    "OrcaChat منصة محادثة مدعومة بالذكاء الاصطناعي تربط المستخدمين بمزوّدين من أطراف ثالثة لنماذج اللغة. وتعمل الخدمة كواجهة؛ فهي لا تولّد مخرجات الذكاء الاصطناعي بنفسها. وتُحفظ كل المحادثات محليًا على جهازك ولا تُحتفظ بها على خوادمنا.",
  "terms.responsibilities": "3. مسؤوليات المستخدم",
  "terms.responsibilities.intro": "أنت وحدك مسؤول عن:",
  "terms.responsibilities.keys": "الحفاظ على سرّية مفاتيح API، إن انطبق ذلك.",
  "terms.responsibilities.content": "كل المحتوى الذي ترسله عبر الخدمة.",
  "terms.responsibilities.laws":
    "التأكد من أن استخدامك يتوافق مع القوانين وسياسات الاستخدام المقبول لأي مزوّد من أطراف ثالثة تتصل به.",
  "terms.acceptableUse": "4. الاستخدام المقبول",
  "terms.acceptableUse.body":
    "توافق على عدم استخدام الخدمة لإنشاء أو نشر محتوى غير قانوني أو ضار أو احتيالي أو ينتهك الحقوق. ولا يجوز لك محاولة تعطيل الخدمة أو إرهاقها أو تجاوز قيودها التقنية.",
  "terms.providers": "5. مزوّدو الطرف الثالث",
  "terms.providers.body":
    "تقدّم استجابات نماذج الذكاء الاصطناعي خدمات مستقلة من أطراف ثالثة (مثل OpenAI وAnthropic وGoogle). ويخضع استخدامك لهذه المزوّدين لشروطها وسياسات الخصوصية الخاصة بها. ولا تتحكّم OrcaChat في مخرجات مزوّدين الطرف الثالث ولا تصادق عليها ولا تضمن دقتها.",
  "terms.ip": "6. الملكية الفكرية",
  "terms.ip.body":
    "جميع الحقوق في شيفرة الخدمة وتصميمها وعلاماتها التجارية محفوظة. وتظل لك الملكية الكاملة لأي محتوى تنشئه باستخدام الخدمة.",
  "terms.disclaimer": "7. إخلاء المسؤولية عن الضمانات",
  "terms.disclaimer.body":
    "تُقدَّم الخدمة «كما هي» و«كما هي متاحة» دون أي ضمانات. وقد تكون مخرجات الذكاء الاصطناعي غير دقيقة أو ناقصة، ولا ينبغي التعامل معها على أنها استشارة مهنية.",
  "terms.liability": "8. حدود المسؤولية",
  "terms.liability.body":
    "في أقصى الحدود التي يسمح بها القانون، لا تتحمّل OrcaChat مسؤولية أي أضرار غير مباشرة أو عرضية أو خاصة أو تبعية ناشئة عن استخدامك للخدمة.",
  "terms.modifications": "9. التعديلات",
  "terms.modifications.body":
    "نحتفظ بحق تحديث هذه الشروط في أي وقت. وستظهر التغييرات الجوهرية في الخدمة. ويعدّ استمرار استخدامك بعد سريان التغييرات قبولًا بها.",
  "terms.contact": "10. التواصل",
  "terms.contact.body":
    "للأسئلة حول هذه الشروط، تواصل معنا عبر قسم {settings} في التطبيق.",

  "privacy.title": "سياسة الخصوصية",
  "privacy.effectiveDate": "تاريخ السريان: سبتمبر 2026",
  "privacy.overview": "نظرة عامة",
  "privacy.overview.body":
    "صُمّم OrcaChat والخصوصية مبدأً أساسيًا فيه. وتوضّح هذه السياسة البيانات القليلة التي تعالجها الخدمة وكيف تُحمى.",
  "privacy.notCollected": "بيانات لا نجمعها",
  "privacy.notCollected.intro": "لا نجمع هذه البيانات ولا نخزّنها ولا نطّلع عليها:",
  "privacy.notCollected.conversations": "محادثاتك أو سجلّ محادثاتك.",
  "privacy.notCollected.credentials": "بيانات اعتماد الحساب، أو البريد الإلكتروني، أو أرقام الهاتف.",
  "privacy.notCollected.behaviour": "سلوك التصفح، أو بصمات الأجهزة، أو ملفات التحليلات.",
  "privacy.storedLocally": "البيانات المخزّنة محليًا على جهازك",
  "privacy.storedLocally.body":
    "تُحفظ كل بيانات المحادثات والإعدادات والتفضيلات حصريًا في التخزين المحلي (IndexedDB) لمتصفحك، وهي مشفّرة أثناء التخزين. ولا تغادر هذه البيانات جهازك إلا إذا صدّرتها صراحةً.",
  "privacy.thirdParty": "البيانات التي يعالجها مزوّدو الطرف الثالث",
  "privacy.thirdParty.body":
    "عند إرسال رسالة، يُمرَّر طلبك إلى مزوّد نموذج الذكاء الاصطناعي الذي اخترته (مثل OpenAI أو Anthropic أو Google). وتعالج هذه المزوّدات مُدخلاتك لتوليد الرد. ولا نتحكّم في كيفية تعاملها مع البيانات بعد المعالجة. راجع سياسة خصوصية كل مزوّد للتفاصيل.",
  "privacy.serverSide": "بيانات الخادم",
  "privacy.serverSide.body":
    "قد تعالج الخدمة مؤقتًا بيانات الطلب الوصفية (مثل معرّفات حدود المعدل والطوابع الزمنية) في الذاكرة لتشغيل واجهة API. وهذه البيانات زائلة، ولا تُحفظ، وتُمحى بعد اكتمال الطلب.",
  "privacy.cookies": "ملفات الارتباط والتتبّع",
  "privacy.cookies.body":
    "لا يستخدم OrcaChat ملفات ارتباط للتتبع ولا نصوص تحليل ولا تقنيات إعلانية. ولا تضع الخدمة أي ملفات ارتباط من أطراف ثالثة.",
  "privacy.retention": "الاحتفاظ بالبيانات وحذفها",
  "privacy.retention.body":
    "تبقى كل البيانات على جهازك ولا تُنقل إلينا أبدًا. وتُحذف المحادثات التي لا نشاط فيها لأكثر من 7 أيام تلقائيًا من هذا الجهاز؛ وتعيد فتح محادثة أو مراسلتها بدء نافذة الـ 7 أيام. أما المحادثات المثبّتة والمؤرشفة فمستثناة وتُحتفظ بها حتى تزيلها. ويجري التنظيف أثناء فتح التطبيق، لذا قد تبقى البيانات على جهاز لم تفتحه على القرص حتى تفتح التطبيق مجددًا. ويمكنك أيضًا مسح كل السجل في أي وقت من {settings} → {clearHistory}. وهذا الإجراء فوري ولا يمكن التراجع عنه.",
  "privacy.rights": "حقوقك",
  "privacy.rights.intro":
    "قد تكون لديك، تبعًا لاختصاصك القضائي، حقوق بموجب قوانين حماية البيانات مثل اللائحة العامة لحماية البيانات (EU/EEA) أو CCPA/CPRA (كاليفورنيا). وبما أننا لا نجمع بياناتك الشخصية ولا نخزّنها، فإن هذه الحقوق تُمارَس مباشرةً عبر التطبيق:",
  "privacy.rights.access": "الوصول ونقل البيانات",
  "privacy.rights.accessBody": "صدّر بياناتك في أي وقت من {settings}.",
  "privacy.rights.erasure": "الحذف",
  "privacy.rights.erasureBody": "احذف كل البيانات فورًا من {settings} → {clearHistory}.",
  "privacy.rights.rectification": "التصحيح",
  "privacy.rights.rectificationBody": "عدّل اسم ملفك الشخصي مباشرةً في {settings}.",
  "privacy.children": "خصوصية الأطفال",
  "privacy.children.body":
    "OrcaChat غير موجّه لمن هم دون سن 13 عامًا (أو دون سن الموافقة الرقمية المطبّق في اختصاصك القضائي). ولا نجمع بيانات الأطفال عن علم.",
  "privacy.changes": "التغييرات على هذه السياسة",
  "privacy.changes.body":
    "قد نحدّث سياسة الخصوصية هذه دوريًا. وستظهر التغييرات الجوهرية في الخدمة. ويعدّ استمرار استخدامك بعد سريان التغييرات قبولًا بها.",
  "privacy.contact": "التواصل",
  "privacy.contact.body":
    "للاستفسارات المتعلقة بالخصوصية، تواصل معنا عبر قسم {settings} في التطبيق.",

  // ---------- Settings: retention ----------
  "settings.retention.title": "مدة الاحتفاظ",
  "settings.retention.description": "كم تُحفظ المحادثات على هذا الجهاز.",
  "settings.retention.auto": "تنظيف تلقائي",
  "settings.retention.autoDesc": "تُحذف المحادثات التي لا نشاط فيها لأكثر من 7 أيام تلقائيًا لتوفير المساحة. فتح محادثة أو إرسال رسالة إليها يعيد ضبط المؤقّت.",
  "settings.retention.exempt": "مستثناة من التنظيف",
  "settings.retention.exemptDesc": "المحادثات المثبّتة والمؤرشفة لا تُحذف تلقائيًا. امسح كل السجل أدناه إن أردت إزالتها.",

  // ---------- Settings: your data ----------
  "settings.data.title": "بياناتك",
  "settings.data.description": "تُحفظ كل البيانات محليًا في هذا المتصفح.",
  "settings.data.clearTitle": "مسح سجلّ المحادثات",
  "settings.data.clearMessage": "هل تريد بالتأكيد حذف كل سجلّ المحادثات؟ لا يمكن التراجع عن ذلك.",
  "settings.data.openChat": "فتح المحادثة",
  "settings.data.unarchive": "إلغاء الأرشفة",
  "settings.data.archivedChats": "المحادثات المؤرشفة",
  "settings.data.deleteAllTitle": "حذف كل المحادثات",
  "settings.data.deleteAllBody":
    "يزيل كل محادثة مخزّنة نهائيًا من هذا الجهاز، بما في ذلك المحادثات المؤرشفة والمثبّتة. ولا يمكن التراجع عن ذلك.",
  "settings.data.clearAll": "مسح كل السجل",

  // ---------- Settings: archived chats ----------
  "settings.archived.countOne":
    "{count} محادثة مؤرشفة. المحادثات المؤرشفة مستثناة من الحذف التلقائي بعد 7 أيام.",
  "settings.archived.countMany":
    "{count} محادثات مؤرشفة. المحادثات المؤرشفة مستثناة من الحذف التلقائي بعد 7 أيام.",
  "settings.archived.empty": "لا شيء مؤرشف",
  "settings.archived.emptyHint":
    "تظهر هنا المحادثات التي تؤرشفها، وتبقى بعيدةً عن الشريط الجانبي، ولا تُحذف تلقائيًا أبدًا.",
  "settings.archived.chatNoun": "المحادثة",
  "settings.archived.unarchiveLabel": "إلغاء أرشفة {title}",
  "settings.archived.deleteLabel": "حذف {title}",

  // ---------- Settings: timestamps ----------
  "settings.time.justNow": "الآن",
  "settings.time.minutesAgo": "قبل {minutes} د",
  "settings.time.hoursAgo": "قبل {hours} س",

  // ---------- Sidebar ----------
  "sidebar.close": "إغلاق الشريط الجانبي",
  "sidebar.newChat": "محادثة جديدة",
  "sidebar.notes": "الملاحظات",
  "sidebar.settings": "الإعدادات",
  "sidebar.openSettings": "فتح الإعدادات",
  "sidebar.workspace": "مساحة العمل",
  "sidebar.tagline": "دردشة ذكاء اصطناعي تراعي الخصوصية",

  // ---------- Chat history ----------
  "history.title": "سجلّ المحادثات",
  "history.pinned": "مثبّتة",
  "history.today": "اليوم",
  "history.empty": "لا محادثات بعد",
  "history.emptyHint": "ابدأ محادثة جديدة",
  "history.options": "خيارات المحادثة",
  "history.rename": "إعادة تسمية",
  "history.delete": "حذف",
  "history.deleteTitle": "حذف المحادثة",
  "history.deleteMessage":
    "هل تريد بالتأكيد حذف «{title}»؟ لا يمكن التراجع عن هذا الإجراء.",
  "history.chats": "المحادثات",
  "history.pinChat": "تثبيت المحادثة",
  "history.unpin": "إلغاء التثبيت",
  "history.archive": "أرشفة",

  // ---------- Chat search ----------
  "search.allMessages": "البحث في كل الرسائل",
  "search.clear": "مسح البحث",
  "search.noMatches": "لا نتائج",
  "search.tryDifferent": "جرّب كلمة أو عبارة أخرى",
  "search.results": "النتائج",

  // ---------- Message bubble ----------
  "message.copy": "نسخ الرسالة",
  "message.edit": "تعديل الرسالة",
  "message.regenerate": "إعادة التوليد",
  "message.websites": "عرض المواقع المرجعية",
  "message.continue": "متابعة",
  "message.downloadImage": "تنزيل الصورة",
  "message.loadingContent": "جارٍ تحميل المحتوى…",
  "message.thinking": "جارٍ التفكير…",
  "message.websitesLabel": "المواقع",
  "message.imageFailed": "تعذّر عرض هذه الصورة.",
  "message.previewAttachment": "معاينة {name}",
  "message.error": "⚠️ **خطأ:**",
  "message.imageError": "فشل توليد الصورة. حاول مرة أخرى.",
  "message.imageUnreachable": "تعذّر الوصول إلى الخادم لتوليد الصورة.",

  // ---------- Composer ----------
  "composer.loadingPreview": "جارٍ تحميل المعاينة…",
  "composer.processingFiles": "جارٍ معالجة الملفات…",
  "composer.resize": "تغيير عرض مربع المحادثة",
  "composer.scrollLatest": "التمرير إلى الأحدث",
  "composer.listening": "جارٍ الاستماع…",
  "composer.aspectRatio": "نسبة أبعاد الصورة",
  "composer.imageFormat": "صيغة الصورة",
  "composer.jpegHint": "JPEG أصغر بكثير؛ وPNG تحافظ على حدّة الحواف والنص",
  "composer.add": "إضافة",
  "composer.addFiles": "إضافة ملفات",
  "composer.addFilesHint": "أضف ملفات أو صورًا (Ctrl+U)",
  "composer.voiceLanguage": "تعيين لغة الإدخال الصوتي",
  "composer.stop": "إيقاف التوليد",
  "composer.send": "إرسال",
  "composer.modeImage": "صورة",
  "composer.modeDeepSearch": "بحث عميق",
  "composer.modeDocument": "مستند",
  "composer.turnOff": "إيقاف {mode}",
  "composer.imageOn": "وضع الصور مُفعّل — انقر للإيقاف",
  "composer.imageOff": "الرسالة التالية تولّد صورة",
  "composer.deepSearchOn": "البحث العميق مُفعّل — انقر للإيقاف",
  "composer.documentOn": "وضع المستندات مُفعّل — انقر للإيقاف",
  "composer.documentOff":
    "الرسالة التالية تكتب مستندًا يمكنك تنزيله بصيغة PDF أو DOCX",
  "composer.websitesOn":
    "المواقع مُفعّلة - ابحث في الويب لحظيًا (انقر للإيقاف)",
  "composer.websitesOff":
    "المواقع مُعطّلة - ابحث في الويب لحظيًا (انقر للتفعيل)",
  "composer.websitesOnLabel": "المواقع (مُفعّلة)",
  "composer.websitesOffLabel": "المواقع (مُعطّلة)",
  "composer.voiceLanguageLabel": "لغة الإدخال الصوتي",
  "composer.startVoice": "إدخال صوتي",
  "composer.stopVoice": "إيقاف الإدخال الصوتي",
  "composer.collapseWidth": "تصغير العرض",
  "composer.expandWidth": "توسيع إلى العرض الكامل",
  "composer.queued": "في الانتظار — يُرسل فور انتهاء الرد الحالي",
  "composer.dropFiles": "أفلِت ملفاتك هنا",
  "composer.maxFileSize": "بحد أقصى 1GB لكل ملف",
  "composer.fileTooLarge": "⚠️ {names} يتجاوز حد 100MB",
  "composer.freeLimitBanner":
    "لقد استخدمت ردودك المجانية العشرة في هذه المحادثة. ابدأ محادثة جديدة للحصول على مجموعة جديدة.",
  "composer.linkBlockedTitle": "لا أستطيع المساعدة في ذلك.",
  "composer.linkBlockedDesc":
    "أُزيل هذا الرابط من رسالتك ولم يُحمَّل أو يُفحص قط.",
  "composer.describeImage": "صف الصورة التي تريد توليدها",
  "composer.quotaLeft": "بقي {remaining} من {limit} اليوم",
  "composer.quotaExhausted": "بلغ الحد اليومي — يُصفَّر عند منتصف الليل",
  "composer.placeholderImage": "صف الصورة التي تريد توليدها...",
  "composer.placeholderResearch": "اطرح سؤالًا للبحث فيه بعمق...",
  "composer.placeholderDocument":
    "صف المستند الذي تريد كتابته، مثل «سيرة ذاتية لوظيفة محلّل بيانات»…",
  "composer.placeholderFiles": "اسأل عن الملف المرفق...",
  "composer.placeholderDefault": "اسأل أي شيء...",
  "composer.voiceUnsupported": "الإدخال الصوتي غير مدعوم هنا (جرّب Chrome أو Edge)",
  "composer.micInsecure":
    "الميكروفون محجوب لأن هذه الصفحة لا تعمل على https:// أو localhost. افتح التطبيق على localhost لاستخدام الإدخال الصوتي.",
  "composer.micDenied":
    "تم رفض إذن الميكروفون. اسمح بالوصول إلى الميكروفون من شريط العنوان ثم حاول مجددًا.",
  "composer.imageNoPreview": "📷 ملف صورة (المعاينة غير متاحة)",
  "composer.fileReadError": "❌ خطأ في قراءة الملف",
  "composer.unknownType": "غير معروف",
  "composer.noContent": "لا محتوى للمعاينة",
  "composer.imagePreviewFooter": "🖼️ معاينة الصورة",
  "composer.textPreviewFooter": "📄 معاينة النص (أول 5000 حرف)",

  // ---------- محادثة جديدة ----------
  "newChat.title": "بماذا يمكنني مساعدتك؟",
  "newChat.subtitle":
    "مجموعتا نماذج مشتركتان للبدء، أو استخدم مفتاحك الخاص من أي مزوّد.",
  "newChat.badgeResearch": "البحث العميق يقرأ الصفحات كاملة",
  "newChat.badgeDocuments": "تُصدَّر المستندات إلى PDF وDOCX",
  "newChat.badgeEngines": "8 محركات بحث، دون أي مفاتيح",

  // ---------- سلسلة المحادثة ----------
  "chat.freeLimitMessage":
    "لقد استخدمت ردودك المجانية العشرة في هذه المحادثة. ابدأ محادثة جديدة أو أضف نموذجك الخاص للمتابعة.",
  "chat.failedResponse": "تعذّر الحصول على رد الذكاء الاصطناعي",
  "chat.connectFailed": "تعذّر الاتصال بخدمة الذكاء الاصطناعي. حاول مرة أخرى.",
  "chat.continueFailed": "تعذّر متابعة التوليد",
  "chat.regenerateFailed": "تعذّرت إعادة توليد الرد",
  "chat.regenerateFailedRetry": "تعذّرت إعادة توليد الرد. حاول مرة أخرى.",
  "chat.filesOnly": "يرجى تحليل الملفات المرفقة:",
  "chat.generatingImage": "جارٍ توليد الصورة…",
  "chat.researching": "جارٍ البحث في المصادر…",
  "chat.pdfNoText": "لا يحتوي ملف PDF على نص قابل للاستخراج.",
  "chat.fileNoText": "لم يُعثر على نص قابل للاستخراج في هذا الملف.",

  // ---------- Model selector ----------
  "model.select": "اختر نموذجًا",
  "model.searchPlaceholder": "ابحث عن نماذج أو الصق معرّف المزوّد/النموذج…",
  "model.close": "إغلاق منتقي النماذج",
  "model.noMatches": "لا نماذج مطابقة",
  "model.baseModel": "النموذج الأساسي",
  "model.noMatchesHint": "جرّب اسمًا آخر، أو أضف مفتاحك الخاص.",
  "model.addKey": "أضف مفتاحك",
  "model.emptyHint":
    "أضف مفتاحك بالأسفل لاستخدام نماذجك الخاصة — OpenAI وAnthropic وGemini وOllama وغيرها.",
  "model.hint.orcaO": "مجاني · OpenRouter · يختار تلقائيًا أسرع نموذج سليم",
  "model.hint.orcaG": "Groq · يختار تلقائيًا أسرع نموذج سليم",

  // ---------- Models manager ----------
  "models.close": "إغلاق مدير النماذج",
  "models.namePlaceholder": "مثال: مساعدي، GPT-5، Llama 3",
  "models.baseUrlPlaceholder": "https://api.mistral.ai/v1",
  "models.keyPlaceholder": "الصق مفتاح API الخاص بك",
  "models.paste": "لصق من الحافظة",
  "models.pasteKey": "لصق مفتاح API من الحافظة",
  "models.remove": "إزالة النموذج",
  "models.title": "النماذج",
  "models.subtitle": "اربط مزوّدًا بمفتاح API الخاص بك",
  "models.countAdded": "تمت إضافة {count}",
  "models.hint.openai": "GPT-4o والإصدارات الأحدث",
  "models.hint.anthropic": "Claude",
  "models.hint.google": "Gemini",
  "models.hint.openrouter": "أي نموذج بمفتاح واحد",
  "models.hint.mistral": "Mistral",
  "models.hint.groq": "استدلال سريع جدًا",
  "models.hint.deepseek": "DeepSeek",
  "models.hint.xai": "Grok",
  "models.hint.ollama": "محلي · بدون مفتاح",
  "models.hint.lmstudio": "محلي · بدون مفتاح",
  "models.chooseProvider": "اختر مزوّدًا",
  "models.chooseProviderDesc":
    "اختر واحدًا لتعبئة نقطة الاتصال. وكل ما عداه يعمل أيضًا — الصق أي عنوان أساس متوافق مع OpenAI أدناه.",
  "models.apiBaseUrl": "عنوان URL الأساسي للواجهة",
  "models.apiBaseUrlHint": "(يُملأ تلقائيًا أعلاه)",
  "models.apiKey": "مفتاح API",
  "models.showKey": "إظهار مفتاح API",
  "models.hideKey": "إخفاء مفتاح API",
  "models.detectHint":
    "اختر مزوّدًا أو الصق عنوان URL الأساسي للواجهة، وسيحدّد OrcaChat أي نموذج يستدعيه.",
  "models.errorName": "يرجى إدخال اسم لهذا النموذج.",
  "models.errorKey": "يرجى إدخال مفتاح API الخاص بك.",
  "models.errorProvider":
    "تعذّر التعرّف على هذا المزوّد. اختر أحد المزوّدين أعلاه، أو الصق عنوان URL الأساسي لواجهة المزوّد (مثل https://api.mistral.ai/v1).",
  "models.errorEndpoint":
    "تعذّر التعرّف على نقطة اتصال واجهة API لهذا المفتاح. الصق عنوان URL الأساسي لواجهة المزوّد (مثل https://api.mistral.ai/v1).",
  "models.errorRejected": "رفض المزوّد مفتاح API هذا.",
  "models.errorUnreachable":
    "تعذّر الوصول إلى المزوّد للتحقق من المفتاح. تحقّق من اتصالك وحاول مرة أخرى.",
  "models.added": "تمت إضافة «{name}» واختياره.",
  "models.removed": "تمت إزالة «{name}».",
  "models.verifying": "جارٍ التحقق من المفتاح…",
  "models.add": "إضافة نموذج",
  "models.keyHint":
    "يُفحص مفتاحك لدى المزوّد قبل حفظه. أما نقاط الاتصال المحلية (Ollama وLM Studio) فتتخطى التحقق.",
  "models.yourModels": "نماذجك",
  "models.empty": "لم تتم إضافة أي نموذج بعد",
  "models.emptyHint":
    "بدون نموذج تحصل على الطبقة المجانية المشتركة — 10 ردود لكل محادثة. أضف مفتاحك الخاص لاستخدام بلا حدود.",
  "models.removeNamed": "إزالة «{name}»",
  "models.removeAction": "إزالة",
  "models.removeTitle": "هل تريد إزالة «{name}»؟",
  "models.removeMessage":
    "يُحذف مفتاح API الخاص به من هذا المتصفح. وسيعود بك الأمر إلى الطبقة المجانية المشتركة. لا يمكن التراجع عن ذلك.",
  "models.footer": "مفاتيح API مشفّرة ومخزّنة في هذا المتصفح فقط",

  // ---------- Guide ----------
  "guide.close": "إغلاق الدليل",
  "guide.navLabel": "أقسام الدليل",
  "guide.open": "الدليل",
  "guide.take": "اقرأ الدليل",
  "guide.apiKeyFormat": "صيغة مفتاح API",
  "guide.freeTier": "جاهز للاستخدام — بدون مفتاح",
  "guide.ownKey": "بمفتاح API الخاص بك",
  "guide.localModels": "نماذج محلية — خصوصية كاملة",
  "guide.imageGeneration": "توليد الصور — بدون مفتاح",
  "guide.imageCaption": "صورة",
  "guide.imageModel": "FLUX.2 [klein] 4B — أوزان مفتوحة برخصة Apache 2.0",
  "guide.imageRegenerate": "إعادة التوليد تحافظ على الأبعاد والترميز الأصليين",
  "guide.imageStorage": "تُحفظ الصور داخل المحادثة كأي رد آخر",
  "guide.imageDaily": "صورتان مجانيتان يوميًا، تتجددان عند منتصف الليل",
  "guide.imageEncoding":
    "JPEG هو الافتراضي لأن كل صورة تُحفظ مضمّنة داخل سجلك المشفّر — أما PNG فيشغل عدة أضعاف الحجم لكنه يحافظ على حدّة الحواف ووضوح النص.",
  "guide.clearAll": "امسح كل شيء لتبدأ من جديد",
  "guide.optionA": "الخيار A — إزالة بيانات OrcaChat فقط",
  "guide.optionB": "الخيار B — إعادة ضبط المتصفح بالكامل",
  "guide.title": "دليل الإعداد",
  "guide.subtitle": "اربط نموذجًا، وتحقّق مما هو مدعوم، وابدأ من جديد",
  "guide.tabSetup": "الإعداد",
  "guide.tabModels": "النماذج المدعومة",
  "guide.tabReset": "إعادة تعيين البيانات",
  "guide.localBadge": "محلي",
  "guide.recommendedBadge": "موصى به",
  "guide.getKey": "احصل على مفتاح",
  "guide.ollamaNote": "يعمل محليًا بالكامل — بياناتك لا تغادر جهازك أبدًا.",
  "guide.ollamaStep1": "نزّل Ollama وثبّته من ollama.com/download.",
  "guide.ollamaStep2":
    "افتح طرفية واسحب نموذجًا، مثل `ollama pull llama3.2` (أو qwen2.5 أو mistral وغيرها).",
  "guide.ollamaStep3":
    "أبقِ تطبيق Ollama يعمل حتى يستمع على http://localhost:11434.",
  "guide.ollamaStep4":
    "في OrcaChat: النماذج → إضافة → عنوان URL للواجهة http://localhost:11434، ثم اختر أي نموذج جلبته.",
  "guide.lmStudioNote": "تطبيق سطح مكتب مجاني لتشغيل نماذج GGUF محليًا.",
  "guide.lmStudioStep1": "نزّل LM Studio من lmstudio.ai وثبّته.",
  "guide.lmStudioStep2":
    "ابحث عن نموذج في الفهرس المدمج ونزّله (مثل Llama 3 أو Mistral أو Qwen).",
  "guide.lmStudioStep3":
    "حمّل النموذج، ثم انتقل إلى Developer → Local Server واضغط Start Server (الافتراضي http://localhost:1234/v1).",
  "guide.lmStudioStep4":
    "في OrcaChat: النماذج → إضافة → عنوان URL للواجهة http://localhost:1234/v1، ثم اختر النموذج المحمّل.",
  "guide.mistralNote": "نماذج قوية مع طبقة مجانية.",
  "guide.mistralStep1": "أنشئ حسابًا على console.mistral.ai.",
  "guide.mistralStep2": "اذهب إلى API Keys → Create new key.",
  "guide.mistralStep3": "انسخ المفتاح والصقه في OrcaChat.",
  "guide.mistralStep4": "النماذج: Mistral Small / Large وCodestral وMinistral.",
  "guide.openRouterNote": "مفتاح واحد لمئات النماذج من مختبرات عديدة.",
  "guide.openRouterStep1":
    "أنشئ حسابًا مجانيًا على openrouter.ai (سجّل الدخول عبر Google أو GitHub).",
  "guide.openRouterStep2": "افتح Settings → Keys → Create Key.",
  "guide.openRouterStep3":
    "انسخ المفتاح (يبدأ بـ sk-or-v1-) والصقه في OrcaChat.",
  "guide.openRouterStep4": "استخدم أي نموذج، بما في ذلك المجانية المنتهية بـ :free.",
  "guide.hfNote": "واجهة Inference مجانية على نماذج أوزان مفتوحة كثيرة.",
  "guide.hfStep1": "أنشئ حسابًا على huggingface.co.",
  "guide.hfStep2": "اذهب إلى Settings → Access Tokens → Create new token.",
  "guide.hfStep3": "اختر دور Read أو Write وانسخ المفتاح (يبدأ بـ hf_).",
  "guide.hfStep4":
    "الصقه في OrcaChat لاستخدام نماذج الأوزان المفتوحة (Llama وMistral وOLMo وEuroLLM…).",
  "guide.dataLocal": "تبقى كل بياناتك على هذا الجهاز.",
  "guide.dataLocalDesc":
    "تُحفظ المحادثات والنماذج والإعدادات ومفاتيح API محليًا في هذا المتصفح فقط — ولا يُرفع أي شيء إلى خادم.",
  "guide.freeTierDesc":
    "يأتي OrcaChat مع طبقة مجانية (بدون مفتاح) ويدعم نماذجك الخاصة للاستخدام بلا حدود.",
  "guide.step1Title": "اختر مزوّدًا",
  "guide.step1Body": "شغّل نموذجًا على جهازك، أو استخدم واجهة أحد مزوّدي السحابة.",
  "guide.step2Title": "الصق مفتاحك",
  "guide.step2Body": "يتحقق OrcaChat من المفتاح لدى المزوّد قبل حفظ أي شيء.",
  "guide.step3Title": "اختره",
  "guide.step3Body": "اختر النموذج من المنتقي في الأعلى وابدأ المحادثة.",
  "guide.localHeading": "على جهازك",
  "guide.localHint":
    "بلا حساب ولا مفتاح، ولا شيء يغادر جهازك. اختر مزوّدًا لعرض الخطوات.",
  "guide.cloudHeading": "المزوّدون السحابيون",
  "guide.cloudHint": "سجّل، وأنشئ مفتاحًا، والصقه. معظمهم لديه طبقة مجانية.",
  "guide.otherProvider":
    "لأي مزوّد آخر متوافق مع OpenAI، الصق عنوان URL للواجهة مع المفتاح. كما يصلح كتابة اسم النموذج (مثلًا «EuroLLM» أو «OLMo» أو «Mistral»).",
  "guide.freeTierLead": "تبدأ كل محادثة بـ",
  "guide.freeTierQuota": "10 ردود ضمن الطبقة المجانية",
  "guide.freeTierTail":
    ". لا حاجة إلى مفتاح API ولا إلى حساب — فتح محادثة جديدة يجدد الحصة. أضف نموذجك الخاص لاستخدام بلا حدود.",
  "guide.ownKeyBody":
    "يحدّد OrcaChat المزوّد تلقائيًا من بادئة المفتاح و/أو عنوان URL للواجهة. يعمل ما يلي بمفتاح فقط:",
  "guide.anyEndpoint": "أي واجهة أخرى متوافقة مع OpenAI (اكتب اسم النموذج)",
  "guide.localOllama": "Ollama — أي نموذج عبر",
  "guide.localLmStudio": "LM Studio — أي نموذج GGUF عبر",
  "guide.localPrivacy": "بلا مفتاح وبلا سحابة — كل رد يُعالَج على جهازك.",
  "guide.imageBodyOpen": "افتح",
  "guide.imageBodyPick": "القائمة بجوار مربع الطلب واختر",
  "guide.imageBodyTail":
    "، ثم صِف الصورة التي تريدها. يظهر فوق مربع الإدخال عنصرا تحكّم أثناء تفعيل هذا الوضع: نسبة الأبعاد (من المربّع إلى فائق العرض) والترميز.",
  "guide.clearAllBody":
    "إذا أردت تسليم الجهاز لشخص آخر، أو ببساطة أن تبدأ من جديد كمستخدم جديد تمامًا، يمكنك مسح كل أثر لـ OrcaChat. ولأن كل البيانات موجودة في هذا المتصفح، تجعل إعادة التعيين الكاملة الموقع يتصرف تمامًا كما كان عند أول فتح.",
  "guide.optionABody":
    "افتح وحدة تحكم المتصفح (F12 → Console)، والصق هذا، ثم اضغط Enter. يزيل إعداداتك ومفاتيحك ومحادثاتك مع بقية الموقع دون تغيير:",
  "guide.optionACaption":
    "يمسح حالة أول تشغيل والنماذج والمفاتيح وسجلّ المحادثات.",
  "guide.optionBBody":
    "الصق هذا لمسح كل ما مخزَّن لهذا الموقع، بما في ذلك أي بيانات من طرف ثالث. سيطلب المتصفح تأكيدك قبل المسح:",
  "guide.optionBCaption": "الخيار الأكثر شمولًا — يمسح كل مفتاح تخزين محلي.",
  "guide.resetOutro":
    "بعد تشغيل أي من المقتطفين، أعد تحميل الصفحة. سيعاملك OrcaChat كزائر جديد ويعيد تعيين حصة الطبقة المجانية.",
  "guide.footer": "تُحفظ مفاتيح API ومحادثاتك محليًا في هذا المتصفح فقط.",

  // ---------- Notes ----------
  "notes.openSidebar": "فتح الشريط الجانبي",
  "notes.select": "اختر ملاحظة",
  "notes.delete": "حذف الملاحظة",
  "notes.new": "ملاحظة جديدة",
  "notes.untitled": "ملاحظة بلا عنوان",
  "notes.titlePlaceholder": "عنوان الملاحظة",
  "notes.bodyPlaceholder": "ابدأ الكتابة…",
  "notes.countOne": "ملاحظة واحدة · محفوظة على هذا الجهاز",
  "notes.countMany": "الملاحظات: {count} · محفوظة على هذا الجهاز",
  "notes.empty": "لا ملاحظات بعد. أنشئ واحدة لتبدأ الكتابة.",
  "notes.yourNotes": "ملاحظاتك",
  "notes.emptyHint":
    "اكتب أفكارك أو ملاحظاتك السريعة أو أي شيء تريد الاحتفاظ به. يدعم Markdown بالكامل — وتُحفظ الملاحظات على هذا الجهاز فقط.",
  "notes.createFirst": "أنشئ ملاحظتك الأولى",
  "notes.deleteNamed": "حذف الملاحظة «{title}»",
  "notes.updated": "آخر تحديث {when}",
  "notes.wordsOne": "كلمة واحدة",
  "notes.wordsMany": "الكلمات: {count}",
  "notes.charactersOne": "حرف واحد",
  "notes.charactersMany": "الأحرف: {count}",
  "notes.savedFormat": "نص منسّق — يُحفظ بصيغة Markdown + GFM",
  "notes.deleteTitle": "حذف الملاحظة؟",
  "notes.deleteMessage": "ستُحذف هذه الملاحظة نهائيًا من هذا الجهاز. لا يمكن التراجع عن ذلك.",

  // ---------- Rich text editor ----------
  "editor.url": "URL",
  "editor.linkPlaceholder": "https://example.com",
  "editor.imagePlaceholder": "https://example.com/image.png",
  "editor.undo": "تراجع",
  "editor.redo": "إعادة",
  "editor.bold": "غامق",
  "editor.italic": "مائل",
  "editor.strikethrough": "يتوسطه خط",
  "editor.inlineCode": "شفرة سطرية",
  "editor.codeBlock": "كتلة شفرة",
  "editor.link": "رابط",
  "editor.image": "صورة",
  "editor.h1": "عنوان 1",
  "editor.h2": "عنوان 2",
  "editor.h3": "عنوان 3",
  "editor.bulletList": "قائمة نقطية",
  "editor.numberedList": "قائمة مرقّمة",
  "editor.taskList": "قائمة مهام",
  "editor.quote": "اقتباس",
  "editor.divider": "فاصل",
  "editor.insert": "إدراج",

  // ---------- Privacy notice ----------
  "notice.appName": "OrcaChat",
  "notice.badge": "الخصوصية",
  "notice.title": "كيف يتعامل OrcaChat مع بياناتك",
  "notice.intro":
    "نؤمن بالشفافية. إليك ما يحدث لبياناتك عند استخدام OrcaChat.",
  "notice.storage.title": "تخزين محلي أولًا",
  "notice.storage.desc":
    "محادثاتك مشفّرة وتُخزَّن على جهازك عبر IndexedDB. لا يُرفع أي شيء إلى خوادمنا.",
  "notice.providers.title": "مزوّدو النماذج عبر الإنترنت",
  "notice.providers.desc":
    "عند استخدام نماذج عبر الإنترنت (OpenRouter وOpenAI وClaude وغيرها)، يُرسل الطلب الحالي إلى ذلك المزوّد لتوليد الرد.",
  "notice.tracking.title": "بلا تتبّع وبلا تحليلات",
  "notice.tracking.desc":
    "لا نستخدم ملفات ارتباط للتتبع ولا نصوصًا تحليلية ولا بصمات سلوكية من أي نوع.",
  "notice.collection.title": "بلا جمع لبيانات شخصية",
  "notice.collection.desc":
    "لا يُطلب بريد إلكتروني ولا رقم هاتف ولا حساب. تُحفظ التفضيلات محليًا في متصفحك فقط.",
  "notice.acknowledge":
    "بمتابعتك فإنك تقرّ بهذا الإشعار. يمكنك مراجعة سياسة الخصوصية الكاملة في أي وقت من الإعدادات.",
  "notice.accept": "قبول",

  // ---------- Document preview ----------
  "doc.open": "فتح معاينة المستند",
  "doc.preview": "معاينة",
  "doc.resize": "اسحب لتغيير حجم المعاينة",
  "doc.discard": "تجاهل تغييراتك",
  "doc.saveAndFinish": "حفظ وإنهاء التحرير",
  "doc.save": "حفظ",
  "doc.editOnPage": "تحرير المستند في الصفحة",
  "doc.edit": "تعديل",
  "doc.download": "تنزيل",
  "doc.collapse": "تصغير المعاينة إلى جانب الشاشة",
  "doc.close": "إغلاق المعاينة",
  "doc.nameHint": "عدّل اسم الملف قبل الحفظ",
  "doc.wordUnreadable": "تعذّرت قراءة ملف Word",
  "doc.wordOpening": "جارٍ فتح مستند Word…",
  "doc.linkAddress": "عنوان الرابط",
  "doc.textFormatting": "تنسيق النص",
  "doc.bold": "غامق (Ctrl+B)",
  "doc.italic": "مائل (Ctrl+I)",
  "doc.underline": "تسطير (Ctrl+U)",
  "doc.strikethrough": "يتوسطه خط",
  "doc.bulletList": "قائمة نقطية",
  "doc.numberedList": "قائمة مرقّمة",
  "doc.link": "إضافة أو تعديل رابط",
  "doc.undo": "تراجع (Ctrl+Z)",
  "doc.redo": "إعادة (Ctrl+Y)",
  "doc.clearFormatting": "مسح التنسيق (ويعيد العنوان إلى نص عادي)",
  "doc.fileName": "اسم ملف {format}",
  "doc.previewFormat": "معاينة {format}",
  "doc.saveAsPdfHint": "افتح نافذة الطباعة، ثم اختر «حفظ بصيغة PDF»",
  "doc.downloadDocxHint": "تنزيل مستند Word",
  "doc.downloadFile": "تنزيل {name}",
  "doc.downloadFormat": "تنزيل {format}",
  "doc.downloadFormatEdited": "تنزيل {format} مع تغييراتك",
  "doc.heading": "عنوان {level}",
  "doc.createFailed": "تعذّر إنشاء الملف.",

  // ---------- PDF preview ----------
  "pdf.previous": "الصفحة السابقة",
  "pdf.next": "الصفحة التالية",
  "pdf.canvasUnsupported": "الرسم على لوحة غير مدعوم",
  "pdf.renderFailed": "تعذّر عرض ملف PDF",

  // ---------- Link preview ----------
  "link.remove": "إزالة معاينة الرابط",
  "link.open": "فتح الرابط",
  "link.unavailable": "المعاينة غير متاحة",
  "link.checkSafety": "تحقّق من أمان هذا الموقع",
  "link.checking": "جارٍ التحقق…",
  "link.alsoTagged": " · مصنّف أيضًا: {tags}",
  "link.safe": "لا توجد تهديدات معروفة",
  "link.caution": "تعامل بحذر",
  "link.unsafe": "غير آمن معروف — لا تفتحه",
  "link.unknown": "تعذّر تحديد مستوى الأمان",

  // ---------- Selection toolbar ----------
  "selection.label": "إجراءات التحديد",
  "selection.copy": "نسخ التحديد",
  "selection.search": "بحث",
  "selection.searchSoon": "البحث — قريبًا",
  "selection.readAloud": "قراءة بصوت عالٍ",
  "selection.stop": "إيقاف",
  "selection.stopReading": "إيقاف القراءة",

  // ---------- Web search ----------
  "sources.heading": "المصادر",
  "sources.referenced": "استشهد الذكاء الاصطناعي بمواقع {count}",
  "sports.dismiss": "إخفاء بطاقة النتيجة",
  "sports.home": "المضيف",
  "sports.away": "الضيف",
  "sports.live": "مباشر",
  "sports.inProgress": "قيد اللعب",
  "sports.matchCenter": "مركز المباراة",
  "sports.poweredBy": "مدعوم بواسطة",
  "sports.vs": "ضد",

  // ---------- Code blocks / markdown ----------
  "code.copy": "نسخ",
  "code.copied": "تم النسخ",
  "code.sandboxTitle": "بيئة تشغيل الشفرة",
  "code.output": "المخرجات",
  "code.run": "تشغيل",
  "code.running": "جارٍ التشغيل…",
  "code.noOutput": "(لا مخرجات)",
} as const;
