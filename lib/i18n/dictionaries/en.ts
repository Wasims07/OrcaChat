/**
 * The English dictionary — and the contract for every other language.
 *
 * `Dictionary` in ../index.tsx is `typeof en`, so a key that exists here and is
 * missing or misspelled in `ar.ts` / `de.ts` / `ru.ts` is a compile error, not
 * an English string leaking through at runtime.
 *
 * Conventions:
 *   - Keys are grouped by area and read as sentences, lowercase after the dot.
 *   - `{placeholders}` are interpolated by `t()`; a runtime value must never be
 *     concatenated into a translated string, because word order differs per
 *     language. Use a placeholder instead.
 *   - Keep the wording short. These sit in dense UI.
 */
export const en = {
  // ---------- Common ----------
  "common.cancel": "Cancel",
  "common.clear": "Clear",
  "common.close": "Close",
  "common.save": "Save",
  "common.delete": "Delete",
  "common.copy": "Copy",
  "common.copied": "Copied",
  "common.add": "Add",
  "common.edit": "Edit",
  "common.view": "View",
  "common.preview": "Preview",
  "common.download": "Download",
  "common.loading": "Loading…",
  "common.loadingPreview": "Loading preview…",
  "common.loadingPdf": "Loading PDF…",
  "common.loadingContent": "Loading content…",
  "common.retry": "Retry",
  "common.dismiss": "Dismiss",
  "common.saving": "Saving",
  "common.saved": "Saved",
  "common.apply": "Apply",
  "common.file": "File",
  "common.document": "Document",
  "common.readFailed": "Failed to read file",
  "common.previewFailed": "Failed to generate preview",
  "common.sheetFailed": "Failed to load sheet",
  "common.previewUnavailable":
    "Preview isn't available for this file type. Download it to open locally.",
  "common.truncated": "... (preview truncated)",

  // ---------- Settings: shell ----------
  "settings.close": "Close settings",
  "settings.navLabel": "Settings sections",
  "settings.version": "Version {version}",
  "settings.appName": "OrcaChat",
  "settings.subtitle": "Preferences are stored on this device only",
  "settings.tab.general": "General",
  "settings.tab.data": "Data & privacy",
  "settings.tab.about": "About",
  "settings.railHint":
    "Chats auto-delete after 7 days of inactivity. Pinned and archived chats are kept.",
  "settings.back": "Back",

  // ---------- Settings: profile ----------
  "settings.profile.title": "Profile",
  "settings.profile.description": "How you appear in this app.",
  "settings.profile.displayName": "Display name",
  "settings.profile.displayNameDesc": "Shown under your profile in the sidebar.",
  "settings.profile.namePlaceholder": "Your name",
  "settings.profile.language": "Language",
  "settings.saveChanges": "Save changes",
  "settings.saved": "Saved",

  // ---------- Settings: appearance ----------
  "settings.appearance.title": "Appearance",
  "settings.appearance.description": "Choose how OrcaChat looks for you.",
  "settings.appearance.theme": "Theme",
  "settings.appearance.themeDesc": "Applies immediately and is remembered on this device.",
  "settings.appearance.themeLabel": "Theme",

  // ---------- Settings: theme ----------
  "settings.theme.dark": "Dark",
  "settings.theme.light": "Light",
  "settings.theme.system": "System",

  // ---------- Settings: about ----------
  "settings.about.tagline":
    "A modern AI chat platform built for privacy and performance.",

  // ---------- Settings: privacy ----------
  "settings.privacy.title": "Privacy & consent",
  "settings.privacy.description":
    "No tracking cookies, and no email or phone is collected.",
  "settings.privacy.consentStatus": "Consent status",
  "settings.privacy.accepted": "Accepted on {date}",
  "settings.privacy.notAccepted":
    "You have not accepted the privacy notice yet.",
  "settings.privacy.review": "Review",
  "settings.privacy.revoke": "Revoke",

  // ---------- Settings: capabilities ----------
  "settings.capabilities.title": "Capabilities",
  "settings.capabilities.description": "What this build can do.",
  "settings.capabilities.multiProvider.title": "Multi-provider support",
  "settings.capabilities.multiProvider.description":
    "Connect OpenAI, Anthropic, Gemini and more. Use your own API key, or start on the free tier.",
  "settings.capabilities.privacy.title": "Privacy-first architecture",
  "settings.capabilities.privacy.description":
    "Your conversations stay on your device. No accounts, no tracking, no server-side history.",
  "settings.capabilities.search.title": "Built-in web search",
  "settings.capabilities.search.description":
    "Real-time answers with numbered sources, plus a deep-research mode that reads pages in full.",
  "settings.capabilities.files.title": "File & document analysis",
  "settings.capabilities.files.description":
    "Upload PDFs, spreadsheets and images, or generate a finished document from a prompt.",
  "settings.capabilities.extensible.title": "Open & extensible",
  "settings.capabilities.extensible.description":
    "Self-hostable, themable, and designed to grow with your needs.",

  // ---------- Settings: legal ----------
  "settings.legal.title": "Legal",
  "settings.legal.description": "The full terms and the full privacy policy.",
  "settings.legal.terms": "Terms of Service",
  "settings.legal.termsDesc": "Effective September 2026.",
  "settings.legal.privacyPolicy": "Privacy Policy",
  "settings.legal.privacyPolicyDesc": "What is stored on your device, and for how long.",

  "terms.title": "Terms of Service",
  "terms.effectiveDate": "Effective date: September 2026",
  "terms.agreement": "1. Agreement to Terms",
  "terms.agreement.body":
    'By accessing or using OrcaChat ("the Service"), you agree to be bound by these Terms of Service. If you do not agree, you may not use the Service.',
  "terms.service": "2. Description of Service",
  "terms.service.body":
    "OrcaChat is an AI-powered chat platform that connects users to third-party language model providers. The Service acts as an interface; it does not generate AI outputs itself. All conversations are stored locally on your device and are not retained on our servers.",
  "terms.responsibilities": "3. User Responsibilities",
  "terms.responsibilities.intro": "You are solely responsible for:",
  "terms.responsibilities.keys": "Maintaining the confidentiality of your API keys, if applicable.",
  "terms.responsibilities.content": "All content you submit through the Service.",
  "terms.responsibilities.laws":
    "Ensuring your use complies with applicable laws and the acceptable use policies of any third-party providers you connect to.",
  "terms.acceptableUse": "4. Acceptable Use",
  "terms.acceptableUse.body":
    "You agree not to use the Service to generate or distribute content that is unlawful, harmful, fraudulent, or infringing. You may not attempt to disrupt, overload, or circumvent the technical limitations of the Service.",
  "terms.providers": "5. Third-Party Providers",
  "terms.providers.body":
    "AI model responses are provided by independent third-party services (e.g., OpenAI, Anthropic, Google). Your use of these providers is subject to their respective terms and privacy policies. OrcaChat does not control, endorse, or guarantee the accuracy of outputs from third-party providers.",
  "terms.ip": "6. Intellectual Property",
  "terms.ip.body":
    "All rights in the Service's code, design, and branding are reserved. You retain full ownership of any content you create using the Service.",
  "terms.disclaimer": "7. Disclaimer of Warranties",
  "terms.disclaimer.body":
    'The Service is provided "as is" and "as available" without warranties of any kind. AI-generated outputs may be inaccurate or incomplete and should not be treated as professional advice.',
  "terms.liability": "8. Limitation of Liability",
  "terms.liability.body":
    "To the maximum extent permitted by law, OrcaChat shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of the Service.",
  "terms.modifications": "9. Modifications",
  "terms.modifications.body":
    "We reserve the right to update these Terms at any time. Material changes will be reflected in the Service. Continued use after changes take effect constitutes acceptance.",
  "terms.contact": "10. Contact",
  "terms.contact.body":
    "For questions about these Terms, reach us through the {settings} section of the application.",

  "privacy.title": "Privacy Policy",
  "privacy.effectiveDate": "Effective date: September 2026",
  "privacy.overview": "Overview",
  "privacy.overview.body":
    "OrcaChat is designed with privacy as a core principle. This policy explains what little data the Service handles and how it is protected.",
  "privacy.notCollected": "Data We Do Not Collect",
  "privacy.notCollected.intro": "We do not collect, store, or have access to:",
  "privacy.notCollected.conversations": "Your conversations or chat history.",
  "privacy.notCollected.credentials":
    "Account credentials, email addresses, or phone numbers.",
  "privacy.notCollected.behaviour":
    "Browsing behavior, device fingerprints, or analytics profiles.",
  "privacy.storedLocally": "Data Stored Locally on Your Device",
  "privacy.storedLocally.body":
    "All chat data, settings, and preferences are stored exclusively in your browser's local storage (IndexedDB) and are encrypted at rest. This data never leaves your device unless you explicitly export it.",
  "privacy.thirdParty": "Data Processed by Third-Party Providers",
  "privacy.thirdParty.body":
    "When you send a message, your prompt is forwarded to the AI model provider you have selected (e.g., OpenAI, Anthropic, Google). These providers process your input to generate a response. We do not control how these providers handle data after processing. Review each provider's privacy policy for details.",
  "privacy.serverSide": "Server-Side Data",
  "privacy.serverSide.body":
    "The Service may temporarily process request metadata (e.g., rate-limit identifiers, timestamps) in memory to operate the API. This data is ephemeral, not persisted, and is discarded after the request completes.",
  "privacy.cookies": "Cookies & Tracking",
  "privacy.cookies.body":
    "OrcaChat does not use tracking cookies, analytics scripts, or advertising technologies. No third-party cookies are set by the Service.",
  "privacy.retention": "Data Retention & Deletion",
  "privacy.retention.body":
    "All data stays on your device and is never transmitted to us. Chats with no activity for more than 7 days are automatically deleted from this device; opening or messaging a chat restarts that 7-day window. Pinned and archived chats are exempt and are kept until you remove them. Cleanup runs while the app is open, so data on a device you have not visited may remain on disk until you next open the app. You can also clear all history at any time from {settings} → {clearHistory}. That action is immediate and irreversible.",
  "privacy.rights": "Your Rights",
  "privacy.rights.intro":
    "Depending on your jurisdiction, you may have rights under data protection laws such as the GDPR (EU/EEA) or CCPA/CPRA (California). Because we do not collect or store your personal data, these rights are exercised directly through the app:",
  "privacy.rights.access": "Access & Portability",
  "privacy.rights.accessBody":
    "export your data at any time from {settings}.",
  "privacy.rights.erasure": "Erasure",
  "privacy.rights.erasureBody":
    "delete all data instantly from {settings} → {clearHistory}.",
  "privacy.rights.rectification": "Rectification",
  "privacy.rights.rectificationBody":
    "edit your profile name directly in {settings}.",
  "privacy.children": "Children's Privacy",
  "privacy.children.body":
    "OrcaChat is not directed to individuals under the age of 13 (or the applicable age of digital consent in your jurisdiction). We do not knowingly collect data from children.",
  "privacy.changes": "Changes to This Policy",
  "privacy.changes.body":
    "We may update this Privacy Policy periodically. Material changes will be reflected in the Service. Your continued use after changes take effect constitutes acceptance.",
  "privacy.contact": "Contact",
  "privacy.contact.body":
    "For privacy-related inquiries, reach us through the {settings} section of the application.",

  // ---------- Settings: retention ----------
  "settings.retention.title": "Retention",
  "settings.retention.description": "How long conversations are kept on this device.",
  "settings.retention.auto": "Automatic cleanup",
  "settings.retention.autoDesc":
    "Chats with no activity for more than 7 days are deleted automatically to save space. Opening or messaging a chat resets the timer.",
  "settings.retention.exempt": "Exempt from cleanup",
  "settings.retention.exemptDesc":
    "Pinned and archived chats are never deleted automatically. Clear all history below if you want them gone.",

  // ---------- Settings: your data ----------
  "settings.data.title": "Your data",
  "settings.data.description": "Everything is stored locally in this browser.",
  "settings.data.clearTitle": "Clear Chat History",
  "settings.data.clearMessage":
    "Are you sure you want to delete all chat history? This cannot be undone.",
  "settings.data.openChat": "Open conversation",
  "settings.data.unarchive": "Unarchive",
  "settings.data.archivedChats": "Archived chats",
  "settings.data.deleteAllTitle": "Delete all conversations",
  "settings.data.deleteAllBody":
    "Permanently removes every stored conversation from this device, including archived and pinned chats. This cannot be undone.",
  "settings.data.clearAll": "Clear all history",

  // ---------- Settings: archived chats ----------
  "settings.archived.countOne":
    "{count} chat archived. Archived chats are exempt from the 7-day auto-delete.",
  "settings.archived.countMany":
    "{count} chats archived. Archived chats are exempt from the 7-day auto-delete.",
  "settings.archived.empty": "Nothing archived",
  "settings.archived.emptyHint":
    "Chats you archive appear here, stay out of the sidebar, and are never deleted automatically.",
  "settings.archived.chatNoun": "chat",
  "settings.archived.unarchiveLabel": "Unarchive {title}",
  "settings.archived.deleteLabel": "Delete {title}",

  // ---------- Settings: timestamps ----------
  "settings.time.justNow": "Just now",
  "settings.time.minutesAgo": "{minutes}m ago",
  "settings.time.hoursAgo": "{hours}h ago",

  // ---------- Sidebar ----------
  "sidebar.close": "Close sidebar",
  "sidebar.newChat": "New Chat",
  "sidebar.notes": "Notes",
  "sidebar.settings": "Settings",
  "sidebar.openSettings": "Open settings",
  "sidebar.workspace": "Workspace",
  "sidebar.tagline": "Privacy-first AI chat",

  // ---------- Chat history ----------
  "history.title": "Chat History",
  "history.pinned": "Pinned",
  "history.today": "Today",
  "history.empty": "No chats yet",
  "history.emptyHint": "Start a new conversation",
  "history.options": "Chat options",
  "history.rename": "Rename",
  "history.delete": "Delete",
  "history.deleteTitle": "Delete Chat",
  "history.deleteMessage":
    "Are you sure you want to delete \"{title}\"? This action cannot be undone.",
  "history.chats": "Chats",
  "history.pinChat": "Pin chat",
  "history.unpin": "Unpin",
  "history.archive": "Archive",

  // ---------- Chat search ----------
  "search.allMessages": "Search all messages",
  "search.clear": "Clear search",
  "search.noMatches": "No matches",
  "search.tryDifferent": "Try a different word or phrase",
  "search.results": "Results",

  // ---------- Message bubble ----------
  "message.copy": "Copy message",
  "message.edit": "Edit message",
  "message.regenerate": "Regenerate",
  "message.websites": "View reference websites",
  "message.continue": "Continue",
  "message.downloadImage": "Download image",
  "message.loadingContent": "Loading content…",
  "message.thinking": "Thinking…",
  "message.websitesLabel": "Websites",
  "message.imageFailed": "This image could not be displayed.",
  "message.previewAttachment": "Preview {name}",
  "message.error": "⚠️ **Error:**",
  "message.imageError": "Image generation failed. Please try again.",
  "message.imageUnreachable":
    "Could not reach the server to generate the image.",

  // ---------- Composer ----------
  "composer.loadingPreview": "Loading preview…",
  "composer.processingFiles": "Processing files…",
  "composer.resize": "Resize chat box width",
  "composer.scrollLatest": "Scroll to latest",
  "composer.listening": "Listening…",
  "composer.aspectRatio": "Image aspect ratio",
  "composer.imageFormat": "Image format",
  "composer.jpegHint": "JPEG is much smaller; PNG keeps crisp edges and text",
  "composer.add": "Add",
  "composer.addFiles": "Add files",
  "composer.addFilesHint": "Add files or photos (Ctrl+U)",
  "composer.voiceLanguage": "Set language for voice input",
  "composer.stop": "Stop generating",
  "composer.send": "Send",
  "composer.modeImage": "Image",
  "composer.modeDeepSearch": "Deep search",
  "composer.modeDocument": "Document",
  "composer.turnOff": "Turn off {mode}",
  "composer.imageOn": "Image mode is on — click to turn off",
  "composer.imageOff": "The next message generates an image",
  "composer.deepSearchOn": "Deep search is on — click to turn off",
  "composer.documentOn": "Document mode is on — click to turn off",
  "composer.documentOff":
    "The next message writes a document you can download as PDF or DOCX",
  "composer.websitesOn":
    "Websites on - search the web in real time (click to turn off)",
  "composer.websitesOff":
    "Websites off - search the web in real time (click to turn on)",
  "composer.websitesOnLabel": "Websites (on)",
  "composer.websitesOffLabel": "Websites (off)",
  "composer.voiceLanguageLabel": "Voice language",
  "composer.startVoice": "Voice input",
  "composer.stopVoice": "Stop voice input",
  "composer.collapseWidth": "Collapse to compact width",
  "composer.expandWidth": "Expand to full width",
  "composer.queued": "Queued — sends when the current reply finishes",
  "composer.dropFiles": "Drop your files here",
  "composer.maxFileSize": "Max 1GB per file",
  "composer.fileTooLarge": "⚠️ {names} exceeds 100MB limit",
  "composer.freeLimitBanner":
    "You've used your 10 free replies for this chat. Start a new chat for a fresh set.",
  "composer.linkBlockedTitle": "I can't help with that.",
  "composer.linkBlockedDesc":
    "That link was removed from your message and was never loaded or checked.",
  "composer.describeImage": "Describe the image to generate",
  "composer.quotaLeft": "{remaining} of {limit} left today",
  "composer.quotaExhausted": "Daily limit reached — resets at midnight",
  "composer.placeholderImage": "Describe the image to generate...",
  "composer.placeholderResearch": "Ask a question to research in depth...",
  "composer.placeholderDocument":
    "Describe the document to write, e.g. “a resume for a data analyst role”…",
  "composer.placeholderFiles": "Ask about the attached file...",
  "composer.placeholderDefault": "Ask anything...",
  "composer.voiceUnsupported":
    "Voice input isn't supported here (try Chrome or Edge)",
  "composer.micInsecure":
    "Microphone is blocked because this page isn't running on https:// or localhost. Open the app on localhost to use voice input.",
  "composer.micDenied":
    "Microphone permission denied. Allow mic access in the address bar and try again.",
  "composer.imageNoPreview": "📷 Image file (preview not available)",
  "composer.fileReadError": "❌ Error reading file",
  "composer.unknownType": "Unknown",
  "composer.noContent": "No content to preview",
  "composer.imagePreviewFooter": "🖼️ Image preview",
  "composer.textPreviewFooter": "📄 Text preview (first 5000 characters)",

  // ---------- New chat ----------
  "newChat.title": "What can I help with?",
  "newChat.subtitle":
    "Two shared model pools to start, or bring your own key from any provider.",
  "newChat.badgeResearch": "Deep research reads full pages",
  "newChat.badgeDocuments": "Documents export to PDF & DOCX",
  "newChat.badgeEngines": "8 search engines, 0 keys required",

  // ---------- Chat thread ----------
  "chat.freeLimitMessage":
    "You've used your 10 free replies for this chat. Start a new chat or add your own model to continue.",
  "chat.failedResponse": "Failed to get AI response",
  "chat.connectFailed": "Failed to connect to AI service. Please try again.",
  "chat.continueFailed": "Failed to continue generation",
  "chat.regenerateFailed": "Failed to regenerate response",
  "chat.regenerateFailedRetry":
    "Failed to regenerate response. Please try again.",
  "chat.filesOnly": "Please analyze the attached files:",
  "chat.generatingImage": "Generating image…",
  "chat.researching": "Researching sources…",
  "chat.pdfNoText": "The PDF contains no extractable text.",
  "chat.fileNoText": "No extractable text found in this file.",

  // ---------- Model selector ----------
  "model.select": "Select model",
  "model.searchPlaceholder": "Search models or paste a provider/model id…",
  "model.close": "Close model picker",
  "model.noMatches": "No matching models",
  "model.baseModel": "Base Model",
  "model.noMatchesHint": "Try a different name, or add your own key.",
  "model.addKey": "Add your key",
  "model.emptyHint":
    "Add your key below to use your own models — OpenAI, Anthropic, Gemini, Ollama and more.",
  "model.hint.orcaO":
    "Free · OpenRouter · auto-selects fastest healthy model",
  "model.hint.orcaG": "Groq · auto-selects fastest healthy model",

  // ---------- Models manager ----------
  "models.close": "Close models manager",
  "models.namePlaceholder": "e.g. My Assistant, GPT-5, Llama 3",
  "models.baseUrlPlaceholder": "https://api.mistral.ai/v1",
  "models.keyPlaceholder": "Paste your API key",
  "models.paste": "Paste from clipboard",
  "models.pasteKey": "Paste API key from clipboard",
  "models.remove": "Remove model",
  "models.title": "Models",
  "models.subtitle": "Connect a provider with your own API key",
  "models.countAdded": "{count} added",
  "models.hint.openai": "GPT-4o and newer",
  "models.hint.anthropic": "Claude",
  "models.hint.google": "Gemini",
  "models.hint.openrouter": "Any model, one key",
  "models.hint.mistral": "Mistral",
  "models.hint.groq": "Very fast inference",
  "models.hint.deepseek": "DeepSeek",
  "models.hint.xai": "Grok",
  "models.hint.ollama": "Local · no key needed",
  "models.hint.lmstudio": "Local · no key needed",
  "models.chooseProvider": "Choose a provider",
  "models.chooseProviderDesc":
    "Pick one to fill in the endpoint. Anything else still works — paste any OpenAI-compatible base URL below.",
  "models.apiBaseUrl": "API base URL",
  "models.apiBaseUrlHint": "(filled in for you above)",
  "models.apiKey": "API key",
  "models.showKey": "Show API key",
  "models.hideKey": "Hide API key",
  "models.detectHint":
    "Pick a provider or paste an API base URL, and OrcaChat will work out which model to call.",
  "models.errorName": "Please enter a name for this model.",
  "models.errorKey": "Please enter your API key.",
  "models.errorProvider":
    "Could not identify this provider. Pick one of the providers above, or paste the provider's API base URL (e.g. https://api.mistral.ai/v1).",
  "models.errorEndpoint":
    "Could not identify an API endpoint for this key. Paste the provider's API base URL (e.g. https://api.mistral.ai/v1).",
  "models.errorRejected": "This API key was rejected by its provider.",
  "models.errorUnreachable":
    "Could not reach the provider to verify the key. Please check your connection and try again.",
  "models.added": "“{name}” added and selected.",
  "models.removed": "“{name}” removed.",
  "models.verifying": "Verifying key…",
  "models.add": "Add model",
  "models.keyHint":
    "Your key is checked against the provider before it is saved. Local endpoints (Ollama, LM Studio) skip verification.",
  "models.yourModels": "Your models",
  "models.empty": "No models added yet",
  "models.emptyHint":
    "Without a model you get the shared free tier — 10 replies per chat. Add your own key for unlimited use.",
  "models.removeNamed": "Remove {name}",
  "models.removeAction": "Remove",
  "models.removeTitle": "Remove “{name}”?",
  "models.removeMessage":
    "Its API key is deleted from this browser. You will fall back to the shared free tier. This cannot be undone.",
  "models.footer": "API keys are encrypted and stored in this browser only",

  // ---------- Guide ----------
  "guide.close": "Close guide",
  "guide.navLabel": "Guide sections",
  "guide.open": "Guide",
  "guide.take": "Take the Guide",
  "guide.apiKeyFormat": "API key format",
  "guide.freeTier": "Out of the box — no key required",
  "guide.ownKey": "With your own API key",
  "guide.localModels": "Local models — fully private",
  "guide.imageGeneration": "Image generation — no key required",
  "guide.imageCaption": "Image",
  "guide.imageModel": "FLUX.2 [klein] 4B — open-weight under Apache 2.0",
  "guide.imageRegenerate": "Regenerate keeps the original shape and encoding",
  "guide.imageStorage": "Pictures are stored in the chat like any other reply",
  "guide.imageDaily": "2 free images a day, resetting at your midnight",
  "guide.imageEncoding":
    "JPEG is the default because each image is kept inline in your encrypted history — PNG is several times larger but keeps crisp edges and readable text.",
  "guide.clearAll": "Clear everything to start fresh",
  "guide.optionA": "Option A — Remove only OrcaChat data",
  "guide.optionB": "Option B — Full browser reset",
  "guide.title": "Setup guide",
  "guide.subtitle": "Connect a model, check what's supported, and start fresh",
  "guide.tabSetup": "Setup",
  "guide.tabModels": "Supported models",
  "guide.tabReset": "Reset data",
  "guide.localBadge": "Local",
  "guide.recommendedBadge": "Recommended",
  "guide.getKey": "Get key",
  "guide.ollamaNote": "Runs 100% locally — your data never leaves your machine.",
  "guide.ollamaStep1": "Download and install Ollama from ollama.com/download.",
  "guide.ollamaStep2":
    "Open a terminal and pull a model, e.g. `ollama pull llama3.2` (or qwen2.5, mistral, etc.).",
  "guide.ollamaStep3":
    "Keep the Ollama app running so it listens on http://localhost:11434.",
  "guide.ollamaStep4":
    "In OrcaChat: Models → Add → API URL http://localhost:11434, then pick any model you pulled.",
  "guide.lmStudioNote": "Free desktop app for running GGUF models locally.",
  "guide.lmStudioStep1": "Download LM Studio from lmstudio.ai and install it.",
  "guide.lmStudioStep2":
    "Search and download a model from the built-in catalog (e.g. Llama 3, Mistral, Qwen).",
  "guide.lmStudioStep3":
    "Load the model, then go to Developer → Local Server and click Start Server (default http://localhost:1234/v1).",
  "guide.lmStudioStep4":
    "In OrcaChat: Models → Add → API URL http://localhost:1234/v1, then pick the loaded model.",
  "guide.mistralNote": "Strong models with a free tier.",
  "guide.mistralStep1": "Sign up at console.mistral.ai.",
  "guide.mistralStep2": "Go to API Keys → Create new key.",
  "guide.mistralStep3": "Copy the key and paste it into OrcaChat.",
  "guide.mistralStep4": "Models: Mistral Small / Large, Codestral, Ministral.",
  "guide.openRouterNote": "One key for hundreds of models from many labs.",
  "guide.openRouterStep1":
    "Create a free account at openrouter.ai (sign in with Google/GitHub).",
  "guide.openRouterStep2": "Open Settings → Keys → Create Key.",
  "guide.openRouterStep3":
    "Copy the key (starts with sk-or-v1-) and paste it into OrcaChat.",
  "guide.openRouterStep4": "Use any model, including free ones suffixed with :free.",
  "guide.hfNote": "Free Inference API on many open-weight models.",
  "guide.hfStep1": "Create an account at huggingface.co.",
  "guide.hfStep2": "Go to Settings → Access Tokens → Create new token.",
  "guide.hfStep3": "Choose Read or Write role and copy the key (starts with hf_).",
  "guide.hfStep4":
    "Paste it into OrcaChat to use open-weight models (Llama, Mistral, OLMo, EuroLLM…).",
  "guide.dataLocal": "All of your data stays on this device.",
  "guide.dataLocalDesc":
    "Conversations, models, settings and API keys are stored locally in this browser only — nothing is uploaded to a server.",
  "guide.freeTierDesc":
    "OrcaChat ships with a free tier (no key required) and supports bring-your-own models for unlimited use.",
  "guide.step1Title": "Pick a provider",
  "guide.step1Body": "Run a model on your own machine, or use a cloud provider's API.",
  "guide.step2Title": "Paste your key",
  "guide.step2Body": "OrcaChat checks it with the provider before saving anything.",
  "guide.step3Title": "Select it",
  "guide.step3Body": "Choose the model from the picker at the top and start chatting.",
  "guide.localHeading": "On your own machine",
  "guide.localHint":
    "No account, no key, nothing leaves your device. Select a provider to see the steps.",
  "guide.cloudHeading": "Cloud providers",
  "guide.cloudHint": "Sign up, create a key, and paste it in. Most have a free tier.",
  "guide.otherProvider":
    "For any other OpenAI-compatible provider, paste the provider API URL together with your key. Typing a model name (for example “EuroLLM”, “OLMo”, “Mistral”) also works.",
  "guide.freeTierLead": "Every chat starts with a",
  "guide.freeTierQuota": "free tier of 10 responses",
  "guide.freeTierTail":
    ". No API key or account needed — opening a new chat refreshes the allowance. Add your own model for unlimited use.",
  "guide.ownKeyBody":
    "OrcaChat identifies the provider automatically from your key prefix and/or API URL. These work with just a key:",
  "guide.anyEndpoint": "Any other OpenAI-compatible endpoint (type the model name)",
  "guide.localOllama": "Ollama — any model via",
  "guide.localLmStudio": "LM Studio — any GGUF model via",
  "guide.localPrivacy":
    "No key, no cloud — every response is processed on your device.",
  "guide.imageBodyOpen": "Open the",
  "guide.imageBodyPick": "menu next to the prompt box and choose",
  "guide.imageBodyTail":
    ", then describe the picture you want. Two controls sit above the input while the mode is on: the aspect ratio (square through ultra-wide) and the encoding.",
  "guide.clearAllBody":
    "If you want to hand the device to someone else, or simply begin again as a brand-new user, you can wipe every trace of OrcaChat. Because all data lives in this browser, a full reset makes the site behave exactly as it did on first open.",
  "guide.optionABody":
    "Open the browser console (F12 → Console), paste this, and press Enter. It removes your settings, keys and conversations while leaving the rest of the site untouched:",
  "guide.optionACaption":
    "Clears first-run state, models, keys & chat history.",
  "guide.optionBBody":
    "Paste this to clear everything stored for this site, including any third-party data. The browser will ask you to confirm before clearing:",
  "guide.optionBCaption":
    "The most thorough option — wipes every local storage key.",
  "guide.resetOutro":
    "After running either snippet, reload the page. OrcaChat will treat you as a first-time visitor and reset your free-tier allowance.",
  "guide.footer":
    "Your API keys and conversations are stored locally in this browser only.",

  // ---------- Notes ----------
  "notes.openSidebar": "Open sidebar",
  "notes.select": "Select note",
  "notes.delete": "Delete note",
  "notes.new": "New note",
  "notes.untitled": "Untitled note",
  "notes.titlePlaceholder": "Note title",
  "notes.bodyPlaceholder": "Start typing…",
  "notes.countOne": "1 note · saved on this device",
  "notes.countMany": "{count} notes · saved on this device",
  "notes.empty": "No notes yet. Create one to start writing.",
  "notes.yourNotes": "Your notes",
  "notes.emptyHint":
    "Write ideas, quick thoughts, or anything you want to keep. Markdown is fully supported — notes are stored only on this device.",
  "notes.createFirst": "Create your first note",
  "notes.deleteNamed": "Delete note {title}",
  "notes.updated": "Updated {when}",
  "notes.wordsOne": "1 word",
  "notes.wordsMany": "{count} words",
  "notes.charactersOne": "1 character",
  "notes.charactersMany": "{count} characters",
  "notes.savedFormat": "Rich text — saved as Markdown + GFM",
  "notes.deleteTitle": "Delete note?",
  "notes.deleteMessage":
    "This note will be permanently removed from this device. This can't be undone.",

  // ---------- Rich text editor ----------
  "editor.url": "URL",
  "editor.linkPlaceholder": "https://example.com",
  "editor.imagePlaceholder": "https://example.com/image.png",
  "editor.undo": "Undo",
  "editor.redo": "Redo",
  "editor.bold": "Bold",
  "editor.italic": "Italic",
  "editor.strikethrough": "Strikethrough",
  "editor.inlineCode": "Inline code",
  "editor.codeBlock": "Code block",
  "editor.link": "Link",
  "editor.image": "Image",
  "editor.h1": "Heading 1",
  "editor.h2": "Heading 2",
  "editor.h3": "Heading 3",
  "editor.bulletList": "Bullet list",
  "editor.numberedList": "Numbered list",
  "editor.taskList": "Task list",
  "editor.quote": "Quote",
  "editor.divider": "Divider",
  "editor.insert": "Insert",

  // ---------- Privacy notice ----------
  "notice.appName": "OrcaChat",
  "notice.badge": "Privacy",
  "notice.title": "How OrcaChat handles your data",
  "notice.intro":
    "We believe in transparency. Here's what happens with your data when you use OrcaChat.",
  "notice.storage.title": "Local-first storage",
  "notice.storage.desc":
    "Your chats are encrypted and stored on your device via IndexedDB. Nothing is uploaded to our servers.",
  "notice.providers.title": "Online model providers",
  "notice.providers.desc":
    "When using online models (OpenRouter, OpenAI, Claude, etc.), your current prompt is sent to that provider to generate a reply.",
  "notice.tracking.title": "No tracking, no analytics",
  "notice.tracking.desc":
    "We do not use tracking cookies, analytics scripts, or behavioral fingerprinting of any kind.",
  "notice.collection.title": "No personal data collection",
  "notice.collection.desc":
    "No email, phone number, or account required. Preferences are stored locally in your browser only.",
  "notice.acknowledge":
    "By continuing you acknowledge this notice. You can review our full privacy policy at any time from Settings.",
  "notice.accept": "Accept",

  // ---------- Document preview ----------
  "doc.open": "Open document preview",
  "doc.preview": "Preview",
  "doc.resize": "Drag to resize preview",
  "doc.discard": "Discard your changes",
  "doc.saveAndFinish": "Save and finish editing",
  "doc.save": "Save",
  "doc.editOnPage": "Edit the document on the page",
  "doc.edit": "Edit",
  "doc.download": "Download",
  "doc.collapse": "Collapse preview to the side",
  "doc.close": "Close preview",
  "doc.nameHint": "Edit the file name before saving",
  "doc.wordUnreadable": "Could not read the Word file",
  "doc.wordOpening": "Opening the Word document…",
  "doc.linkAddress": "Link address",
  "doc.textFormatting": "Text formatting",
  "doc.bold": "Bold (Ctrl+B)",
  "doc.italic": "Italic (Ctrl+I)",
  "doc.underline": "Underline (Ctrl+U)",
  "doc.strikethrough": "Strikethrough",
  "doc.bulletList": "Bulleted list",
  "doc.numberedList": "Numbered list",
  "doc.link": "Add or edit a link",
  "doc.undo": "Undo (Ctrl+Z)",
  "doc.redo": "Redo (Ctrl+Y)",
  "doc.clearFormatting": "Clear formatting (also returns a heading to Text)",
  "doc.fileName": "{format} file name",
  "doc.previewFormat": "Preview the {format}",
  "doc.saveAsPdfHint": "Open the print dialog, then choose “Save as PDF”",
  "doc.downloadDocxHint": "Download a Word document",
  "doc.downloadFile": "Download {name}",
  "doc.downloadFormat": "Download the {format}",
  "doc.downloadFormatEdited": "Download the {format} with your changes",
  "doc.heading": "{level} heading",
  "doc.createFailed": "Could not create the file.",

  // ---------- PDF preview ----------
  "pdf.previous": "Previous page",
  "pdf.next": "Next page",
  "pdf.canvasUnsupported": "Canvas is not supported",
  "pdf.renderFailed": "Failed to render PDF",

  // ---------- Link preview ----------
  "link.remove": "Remove link preview",
  "link.open": "Open link",
  "link.unavailable": "Preview unavailable",
  "link.checkSafety": "Check if this site is safe",
  "link.checking": "Checking…",
  "link.alsoTagged": " · also tagged: {tags}",
  "link.safe": "No known threat found",
  "link.caution": "Treat with caution",
  "link.unsafe": "Known unsafe — do not open",
  "link.unknown": "Safety could not be determined",

  // ---------- Selection toolbar ----------
  "selection.label": "Selection actions",
  "selection.copy": "Copy selection",
  "selection.search": "Search",
  "selection.searchSoon": "Search — coming soon",
  "selection.readAloud": "Read aloud",
  "selection.stop": "Stop",
  "selection.stopReading": "Stop reading",

  // ---------- Web search ----------
  "sources.heading": "Sources",
  "sources.referenced": "The AI referenced {count} websites",
  "sports.dismiss": "Dismiss score card",
  "sports.home": "Home",
  "sports.away": "Away",
  "sports.live": "LIVE",
  "sports.inProgress": "In progress",
  "sports.matchCenter": "Match center",
  "sports.poweredBy": "Powered by",
  "sports.vs": "vs",

  // ---------- Code blocks / markdown ----------
  "code.copy": "Copy",
  "code.copied": "Copied",
  "code.sandboxTitle": "Code sandbox",
  "code.output": "Output",
  "code.run": "Run",
  "code.running": "Running…",
  "code.noOutput": "(no output)",
} as const;

export type Dictionary = typeof en;