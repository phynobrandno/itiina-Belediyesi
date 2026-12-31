
import { useEffect, useState } from "react";
import { Globe, ChevronDown } from "lucide-react";
import "./LanguageSwitcher.css";

const LANGUAGES = [
  { code: "ar", name: "Arabic" },
  { code: "en", name: "English" },
  { code: "de", name: "German" },
  { code: "ur", name: "Urdu" },
  { code: "tr", name: "Turkish" },
];

const CONTAINER_ID = "gc-google-translate-hidden";
const GOOGLE_TRANSLATION_FONT = 'font[style*="vertical-align"]';
const NON_TRANSLATABLE_SELECTOR =
  ".notranslate, [translate='no'], #gc-google-translate-hidden, .goog-te-gadget, .skiptranslate";

let googlePromise;

function loadGoogleTranslate() {
  if (window.google?.translate?.TranslateElement) {
    return Promise.resolve();
  }

  if (googlePromise) return googlePromise;

  googlePromise = new Promise((resolve, reject) => {
    window.googleTranslateElementInit = resolve;

    const script = document.createElement("script");
    script.src =
      "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    script.async = true;

    script.onerror = () => {
      googlePromise = null;
      reject(new Error("Google Translate failed to load."));
    };

    document.head.appendChild(script);
  });

  return googlePromise;
}

/*
  Protect personal information from Google Translate.

  Important:
  Explicitly marking React-rendered personal information with
  translate="no" and className="notranslate" is the most reliable method.
  This helper also protects email addresses already present in the DOM.
*/
function protectPersonalInformation() {
  // Protect elements already explicitly marked by React.
  document
    .querySelectorAll(".notranslate, [translate='no']")
    .forEach((element) => {
      element.setAttribute("translate", "no");
      element.classList.add("notranslate");
    });

  // Protect visible email addresses.
  const emailPattern =
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT
  );

  const textNodes = [];

  while (walker.nextNode()) {
    textNodes.push(walker.currentNode);
  }

  textNodes.forEach((textNode) => {
    if (!emailPattern.test(textNode.nodeValue || "")) {
      emailPattern.lastIndex = 0;
      return;
    }

    emailPattern.lastIndex = 0;

    const parent = textNode.parentElement;

    if (!parent) return;

    // Avoid changing scripts, styles, or existing protected elements.
    if (
      parent.closest(
        "script, style, textarea, input, select, option, .notranslate, [translate='no']"
      )
    ) {
      return;
    }

    parent.setAttribute("translate", "no");
    parent.classList.add("notranslate");
  });
}

function isGoogleTranslateMutation(mutation) {
  const target =
    mutation.target.nodeType === Node.ELEMENT_NODE
      ? mutation.target
      : mutation.target.parentElement;

  if (target?.closest(NON_TRANSLATABLE_SELECTOR)) {
    return true;
  }

  if (mutation.type === "characterData") {
    return Boolean(target?.closest(GOOGLE_TRANSLATION_FONT));
  }

  const changedNodes = [
    ...mutation.addedNodes,
    ...mutation.removedNodes,
  ];
  const changedElements = changedNodes.filter(
    (node) => node.nodeType === Node.ELEMENT_NODE
  );

  return (
    changedElements.length > 0 &&
    changedElements.every(
      (node) =>
        node.matches(GOOGLE_TRANSLATION_FONT) ||
        node.matches(NON_TRANSLATABLE_SELECTOR)
    )
  );
}

// Hide Google's translation banner without removing its translation engine.
function hideGoogleBanner() {
  document
    .querySelectorAll(
      ".goog-te-banner-frame, iframe.goog-te-banner-frame, .goog-te-balloon-frame, #goog-gt-tt"
    )
    .forEach((element) => {
      element.style.setProperty("display", "none", "important");
      element.style.setProperty("visibility", "hidden", "important");
      element.style.setProperty("height", "0", "important");
      element.style.setProperty("max-height", "0", "important");
    });

  document.documentElement.style.setProperty(
    "margin-top",
    "0",
    "important"
  );

  document.documentElement.style.setProperty("top", "0", "important");

  document.body.style.setProperty("margin-top", "0", "important");
  document.body.style.setProperty("top", "0", "important");

  document.querySelectorAll("body > .skiptranslate").forEach((element) => {
    if (
      !element.contains(document.getElementById(CONTAINER_ID)) &&
      !element.querySelector(".goog-te-combo")
    ) {
      element.style.setProperty("display", "none", "important");
    }
  });

}

export default function LanguageSwitcher({ compact = false }) {
  const [language, setLanguage] = useState(
    () => localStorage.getItem("gc-language") || "en"
  );

  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let observer;
    let selectorTimer;
    let translationTimer;

    function startBannerProtection() {
      hideGoogleBanner();
      protectPersonalInformation();

      observer = new MutationObserver((mutations) => {
        hideGoogleBanner();

        const appContentChanged = mutations.some(
          (mutation) => !isGoogleTranslateMutation(mutation)
        );

        if (!appContentChanged) return;

        protectPersonalInformation();

        const savedLanguage =
          localStorage.getItem("gc-language") || "en";

        if (savedLanguage === "en") return;

        clearTimeout(translationTimer);
        translationTimer = setTimeout(() => {
          if (cancelled) return;

          const googleSelect = document.querySelector(".goog-te-combo");

          if (!googleSelect) return;

          googleSelect.value = savedLanguage;
          googleSelect.dispatchEvent(
            new Event("change", { bubbles: true })
          );
          hideGoogleBanner();
        }, 250);
      });

      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    async function initialize() {
      try {
        await loadGoogleTranslate();

        if (cancelled) return;

        if (!document.getElementById(CONTAINER_ID)) {
          const container = document.createElement("div");
          container.id = CONTAINER_ID;
          container.className = "notranslate";
          container.setAttribute("translate", "no");

          document.body.appendChild(container);

          new window.google.translate.TranslateElement(
            {
              pageLanguage: "en",
              includedLanguages: "ar,en,de,ur,tr",
              autoDisplay: false,
            },
            CONTAINER_ID
          );
        }

        startBannerProtection();

        const waitForSelector = () => {
          if (cancelled) return;

          const googleSelect = document.querySelector(".goog-te-combo");

          if (googleSelect) {
            setReady(true);

            const savedLanguage =
              localStorage.getItem("gc-language") || "en";

            if (savedLanguage !== "en") {
              googleSelect.value = savedLanguage;
              googleSelect.dispatchEvent(
                new Event("change", { bubbles: true })
              );
            }

            hideGoogleBanner();
            return;
          }

          selectorTimer = setTimeout(waitForSelector, 300);
        };

        waitForSelector();
      } catch (error) {
        console.error("Google Translate initialization:", error);
      }
    }

    initialize();

    return () => {
      cancelled = true;
      observer?.disconnect();
      clearTimeout(selectorTimer);
      clearTimeout(translationTimer);
    };
  }, []);

  function changeLanguage(event) {
    const selected = event.target.value;

    setLanguage(selected);
    localStorage.setItem("gc-language", selected);

    if (selected === "en") {
      document.cookie =
        "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/";

      document.cookie =
        `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${window.location.hostname}`;

      window.location.reload();
      return;
    }

    const googleSelect = document.querySelector(".goog-te-combo");

    if (!googleSelect) {
      console.warn("Google Translate is not ready yet.");
      return;
    }

    googleSelect.value = selected;
    googleSelect.dispatchEvent(
      new Event("change", { bubbles: true })
    );

    hideGoogleBanner();
    setTimeout(hideGoogleBanner, 300);
    setTimeout(hideGoogleBanner, 1000);
  }

  return (
    <div
      className={`gc-language-switcher ${
        compact ? "gc-language-compact" : ""
      }`}
    >
      <Globe size={19} />

      <select
        value={language}
        onChange={changeLanguage}
        aria-label="Select website language"
        disabled={!ready}
      >
        {LANGUAGES.map((item) => (
          <option key={item.code} value={item.code}>
            {item.name}
          </option>
        ))}
      </select>

      <ChevronDown
        size={16}
        className="gc-language-chevron"
      />
    </div>
  );
}
