
import { useEffect, useId } from "react";
import "./GoogleTranslate.css";

const SCRIPT_ID = "google-translate-widget-script";

const registeredContainers = new Set();
const initializedContainers = new Set();

let scriptPromise = null;

function initializeGoogleTranslate(containerId) {
  const translateApi = window.google?.translate;
  const container = document.getElementById(containerId);

  if (
    !translateApi?.TranslateElement ||
    !container ||
    initializedContainers.has(containerId)
  ) {
    return;
  }

  try {
    new translateApi.TranslateElement(
      {
        pageLanguage: "en",
        includedLanguages: "en,tr,fr,ar,de,es,ur",
        autoDisplay: false,
        layout: translateApi.TranslateElement.InlineLayout.SIMPLE,
      },
      containerId
    );

    initializedContainers.add(containerId);
  } catch (error) {
    console.error("Google Translate could not initialize:", error);
  }
}

function loadGoogleTranslateScript() {
  if (window.google?.translate?.TranslateElement) {
    return Promise.resolve();
  }

  if (scriptPromise) {
    return scriptPromise;
  }

  scriptPromise = new Promise((resolve, reject) => {
    window.googleTranslateElementInit = () => {
      registeredContainers.forEach(initializeGoogleTranslate);
      resolve();
    };

    let script = document.getElementById(SCRIPT_ID);

    if (script) {
      script.addEventListener(
        "load",
        () => {
          registeredContainers.forEach(initializeGoogleTranslate);
          resolve();
        },
        { once: true }
      );

      script.addEventListener("error", reject, { once: true });
      return;
    }

    script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src =
      "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    script.async = true;
    script.onerror = reject;

    document.head.appendChild(script);
  });

  return scriptPromise;
}

export default function GoogleTranslate({ compact = false }) {
  const generatedId = useId();
  const containerId = `google-translate-${generatedId.replace(/:/g, "")}`;

  useEffect(() => {
    registeredContainers.add(containerId);

    if (window.google?.translate?.TranslateElement) {
      initializeGoogleTranslate(containerId);
    } else {
      loadGoogleTranslateScript()
        .then(() => initializeGoogleTranslate(containerId))
        .catch((error) => {
          console.error("Google Translate script failed to load:", error);
        });
    }

    return () => {
      registeredContainers.delete(containerId);
      initializedContainers.delete(containerId);
    };
  }, [containerId]);

  return (
    <div
      className={`gc-google-translate ${
        compact ? "gc-google-translate-compact" : ""
      }`}
    >
      <div id={containerId} />
    </div>
  );
}
