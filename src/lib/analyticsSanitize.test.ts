import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  sanitizeAnalyticsUrl,
  sanitizeAnalyticsValue,
  sanitizePostHogEvent,
} from "./analyticsSanitize.ts";

const FAKE_ACCESS = "fake-access-token";
const FAKE_REFRESH = "fake-refresh-token";
const FAKE_PROVIDER = "fake-provider-token";
const FAKE_PROVIDER_REFRESH = "fake-provider-refresh-token";
const FAKE_HASH = "fake-token-hash";
const FAKE_CODE = "fake-auth-code";

const CALLBACK_HASH =
  `https://registruti.app/auth/callback#access_token=${FAKE_ACCESS}` +
  `&refresh_token=${FAKE_REFRESH}` +
  `&provider_token=${FAKE_PROVIDER}` +
  `&provider_refresh_token=${FAKE_PROVIDER_REFRESH}` +
  `&expires_in=3600&token_type=bearer&type=signup`;

function assertNoSecrets(value: unknown): void {
  const dumped = JSON.stringify(value);
  for (const secret of [
    FAKE_ACCESS,
    FAKE_REFRESH,
    FAKE_PROVIDER,
    FAKE_PROVIDER_REFRESH,
    FAKE_HASH,
    FAKE_CODE,
  ]) {
    assert.equal(dumped.includes(secret), false, `quedó el secreto ${secret} en ${dumped}`);
  }
}

describe("sanitizeAnalyticsUrl", () => {
  it("saca los tokens del hash del callback y deja el path", () => {
    assert.equal(sanitizeAnalyticsUrl(CALLBACK_HASH), "https://registruti.app/auth/callback");
  });

  it("conserva UTM y otros parámetros que no son secretos", () => {
    const url =
      "https://registruti.app/login?utm_source=google&utm_medium=cpc&utm_campaign=lifetime" +
      "&utm_content=hero&utm_term=horas&next=%2Fsettings%3Fupgrade%3D1" +
      `#access_token=${FAKE_ACCESS}&refresh_token=${FAKE_REFRESH}`;
    assert.equal(
      sanitizeAnalyticsUrl(url),
      "https://registruti.app/login?utm_source=google&utm_medium=cpc&utm_campaign=lifetime" +
        "&utm_content=hero&utm_term=horas&next=%2Fsettings%3Fupgrade%3D1"
    );
  });

  it("saca token_hash y code de la query sin tocar type ni UTM", () => {
    const url =
      `https://registruti.app/auth/callback?token_hash=${FAKE_HASH}&type=email` +
      `&code=${FAKE_CODE}&utm_source=newsletter`;
    assert.equal(
      sanitizeAnalyticsUrl(url),
      "https://registruti.app/auth/callback?type=email&utm_source=newsletter"
    );
  });

  it("no altera una URL normal con ancla y UTM", () => {
    const url = "https://registruti.app/precios?utm_source=blog#planes";
    assert.equal(sanitizeAnalyticsUrl(url), url);
  });

  it("sanea un path relativo del callback", () => {
    assert.equal(
      sanitizeAnalyticsUrl(`/auth/callback#access_token=${FAKE_ACCESS}`),
      "/auth/callback"
    );
  });
});

describe("sanitizeAnalyticsValue", () => {
  it("sanea propiedades de primer nivel", () => {
    const sanitized = sanitizeAnalyticsValue({
      $current_url: CALLBACK_HASH,
      $session_entry_url: CALLBACK_HASH,
      $referrer: "https://accounts.google.com/",
      utm_source: "google",
    });
    assert.deepEqual(sanitized, {
      $current_url: "https://registruti.app/auth/callback",
      $session_entry_url: "https://registruti.app/auth/callback",
      $referrer: "https://accounts.google.com/",
      utm_source: "google",
    });
    assertNoSecrets(sanitized);
  });

  it("sanea un payload anidado con forma de $web_vitals", () => {
    const payload = {
      $current_url: CALLBACK_HASH,
      $pathname: "/tracker",
      $web_vitals_LCP_event: {
        name: "LCP",
        value: 1234,
        $current_url: CALLBACK_HASH,
        navigationURL: CALLBACK_HASH,
        attribution: { url: CALLBACK_HASH },
      },
      $web_vitals_LCP_value: 1234,
      $web_vitals_FCP_event: {
        name: "FCP",
        $current_url: CALLBACK_HASH,
      },
    };
    const sanitized = sanitizeAnalyticsValue(payload) as typeof payload;
    assert.equal(sanitized.$current_url, "https://registruti.app/auth/callback");
    assert.equal(sanitized.$pathname, "/tracker");
    assert.equal(sanitized.$web_vitals_LCP_event.$current_url, "https://registruti.app/auth/callback");
    assert.equal(sanitized.$web_vitals_LCP_event.navigationURL, "https://registruti.app/auth/callback");
    assert.equal(sanitized.$web_vitals_LCP_event.attribution.url, "https://registruti.app/auth/callback");
    assert.equal(sanitized.$web_vitals_FCP_event.$current_url, "https://registruti.app/auth/callback");
    assert.equal(sanitized.$web_vitals_LCP_value, 1234);
    assertNoSecrets(sanitized);
  });

  it("sanea las claves de URL de un heatmap", () => {
    const sanitized = sanitizeAnalyticsValue({
      $heatmap_data: {
        [CALLBACK_HASH]: [{ x: 1, y: 2 }],
        "https://registruti.app/tracker": [{ x: 3, y: 4 }],
      },
    }) as { $heatmap_data: Record<string, unknown> };
    assert.deepEqual(Object.keys(sanitized.$heatmap_data).sort(), [
      "https://registruti.app/auth/callback",
      "https://registruti.app/tracker",
    ]);
    assertNoSecrets(sanitized);
  });

  it("conserva el ? cuando el primer parámetro de la query es un secreto", () => {
    const chain = `a:href="/auth/callback?code=${FAKE_CODE}&utm_source=mail"`;
    const sanitized = sanitizeAnalyticsValue({ $elements_chain: chain }) as {
      $elements_chain: string;
    };
    assert.equal(sanitized.$elements_chain, 'a:href="/auth/callback?utm_source=mail"');
    assertNoSecrets(sanitized);
  });

  it("saca el ? sobrante cuando el único parámetro de la query es un secreto", () => {
    const chain = `a:href="/auth/callback?code=${FAKE_CODE}"`;
    const sanitized = sanitizeAnalyticsValue({ $elements_chain: chain }) as {
      $elements_chain: string;
    };
    assert.equal(sanitized.$elements_chain, 'a:href="/auth/callback"');
    assertNoSecrets(sanitized);
  });

  it("saca un nombre de parámetro codificado en el texto", () => {
    const chain = `a:href="/auth/callback?access%5Ftoken=${FAKE_ACCESS}&utm_source=mail"`;
    const sanitized = sanitizeAnalyticsValue({ $elements_chain: chain }) as {
      $elements_chain: string;
    };
    assert.equal(sanitized.$elements_chain, 'a:href="/auth/callback?utm_source=mail"');
    assertNoSecrets(sanitized);
  });

  it("no deja pasar un secreto anidado más allá del límite de profundidad", () => {
    let deep: Record<string, unknown> = { access_token: FAKE_ACCESS, keep: "visible" };
    for (let level = 0; level < 12; level += 1) deep = { child: deep };
    const sanitized = sanitizePostHogEvent({
      event: "$set",
      properties: { utm_source: "google" },
      $set_once: deep,
    });
    assert.ok(sanitized);
    assert.equal(sanitized.properties?.utm_source, "google");
    assertNoSecrets(sanitized);
    assert.equal(JSON.stringify(sanitized).includes("visible"), false);
  });

  it("deja igual un texto sin secretos", () => {
    const sanitized = sanitizeAnalyticsValue({
      question: "Continue?",
      language: "C#",
      title: "Tom && Jerry",
      $elements_chain: 'button:text="Continue?"',
    });
    assert.deepEqual(sanitized, {
      question: "Continue?",
      language: "C#",
      title: "Tom && Jerry",
      $elements_chain: 'button:text="Continue?"',
    });
  });

  it("deja pasar un evento normal", () => {
    const event = sanitizePostHogEvent({
      event: "signed_up",
      properties: { token: "phc_fake_project_key", login_method: "google", utm_source: "blog" },
    });
    assert.deepEqual(event, {
      event: "signed_up",
      properties: { token: "phc_fake_project_key", login_method: "google", utm_source: "blog" },
    });
  });

  it("saca tokens de un $elements_chain de autocapture", () => {
    const chain =
      `a.btn:href="https://registruti.app/auth/callback#access_token=${FAKE_ACCESS}` +
      `&refresh_token=${FAKE_REFRESH}"`;
    const sanitized = sanitizeAnalyticsValue({ $elements_chain: chain }) as {
      $elements_chain: string;
    };
    assert.equal(sanitized.$elements_chain.includes(FAKE_ACCESS), false);
    assert.equal(sanitized.$elements_chain.includes(FAKE_REFRESH), false);
    assert.equal(sanitized.$elements_chain.includes("/auth/callback"), true);
  });

  it("borra propiedades cuyo nombre es un secreto y conserva properties.token de PostHog", () => {
    const sanitized = sanitizeAnalyticsValue({
      token: "phc_fake_project_key",
      access_token: FAKE_ACCESS,
      refresh_token: FAKE_REFRESH,
      distinct_id: "user-1",
    });
    assert.deepEqual(sanitized, {
      token: "phc_fake_project_key",
      distinct_id: "user-1",
    });
  });
});

describe("sanitizePostHogEvent", () => {
  it("sanea properties, $set y $set_once, y conserva UTM", () => {
    const event = sanitizePostHogEvent({
      event: "$identify",
      properties: {
        token: "phc_fake_project_key",
        $current_url: "https://registruti.app/auth/callback#",
        $session_entry_url: CALLBACK_HASH,
        $web_vitals_CLS_event: { $current_url: CALLBACK_HASH },
        utm_source: "google",
      },
      $set: {
        $current_url: CALLBACK_HASH,
        email: "persona@example.com",
      },
      $set_once: {
        $initial_current_url:
          `https://registruti.app/?utm_source=google&utm_medium=cpc#access_token=${FAKE_ACCESS}`,
        $initial_referrer: "https://registruti.app/blog?utm_campaign=seo",
      },
    });

    assert.ok(event);
    assert.equal(event.properties?.token, "phc_fake_project_key");
    assert.equal(event.properties?.$current_url, "https://registruti.app/auth/callback");
    assert.equal(event.properties?.$session_entry_url, "https://registruti.app/auth/callback");
    assert.equal(
      (event.properties?.$web_vitals_CLS_event as { $current_url: string }).$current_url,
      "https://registruti.app/auth/callback"
    );
    assert.equal(event.properties?.utm_source, "google");
    assert.equal(event.$set?.$current_url, "https://registruti.app/auth/callback");
    assert.equal(event.$set?.email, "persona@example.com");
    assert.equal(
      event.$set_once?.$initial_current_url,
      "https://registruti.app/?utm_source=google&utm_medium=cpc"
    );
    assert.equal(event.$set_once?.$initial_referrer, "https://registruti.app/blog?utm_campaign=seo");
    assertNoSecrets(event);
  });

  it("descarta el evento si el saneado falla", () => {
    const properties = {};
    Object.defineProperty(properties, "boom", {
      enumerable: true,
      get() {
        throw new Error("boom");
      },
    });
    assert.equal(sanitizePostHogEvent({ event: "signed_up", properties }), null);
  });
});
