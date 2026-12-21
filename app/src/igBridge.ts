// Connects the summarizer to the hidden Instagram WebView mounted in the root layout.
// The WebView shares cookies with the login screen, so it sees Reels the way the user does.

export type WebViewReel = {
  videoUrl?: string;
  caption?: string;
  comments?: { text: string; likes?: number; byCreator?: boolean }[];
  /** Instagram showed its login page in place of the Reel. */
  loginWall?: boolean;
  /** The WebView holds an Instagram session cookie. */
  loggedIn?: boolean;
};

type Handler = (code: string, mediaId: string) => Promise<WebViewReel>;

let handler: Handler | null = null;

export function setInstagramHandler(h: Handler | null) {
  handler = h;
}

export function hasInstagramWebView(): boolean {
  return handler !== null;
}

export function fetchReelInWebView(code: string, mediaId: string): Promise<WebViewReel> {
  if (!handler) return Promise.reject(new Error("The Instagram view is not ready."));
  return handler(code, mediaId);
}

/** A normal Chrome signature. Instagram refuses logins from a signature marked as an embedded view. */
export const IG_WEBVIEW_UA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

/** Runs before the page. Stops hidden Reels from playing sound. */
export const IG_MUTE_SCRIPT = `
(function () {
  try {
    HTMLMediaElement.prototype.play = function () { this.muted = true; return Promise.resolve(); };
  } catch (e) {}
})();
true;`;

/** Runs in the Reel page. Looks for the video address and reports back once. */
export function reelFinderScript(code: string, mediaId: string): string {
  return `
(function () {
  var CODE = ${JSON.stringify(code)}, MEDIA_ID = ${JSON.stringify(mediaId)};
  var done = false, started = Date.now(), askedApi = false;
  function loggedIn() { return /(^|;\\s*)ds_user_id=\\d+/.test(document.cookie); }
  function post(o) {
    o.loggedIn = loggedIn();
    window.ReactNativeWebView.postMessage(JSON.stringify(o));
  }
  function withTimeout(p, ms) {
    return Promise.race([p, new Promise(function (r) { setTimeout(function () { r(null); }, ms); })]);
  }
  function api(path) {
    return fetch(path, { headers: { "X-IG-App-ID": "936619743392459" }, credentials: "include" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  // When logged in, add the full caption and the top comments. Gives up after 7 seconds.
  function send(o) {
    if (done) return;
    done = true;
    if (!loggedIn()) return post(o);
    withTimeout(Promise.all([
      o.fullCaption ? Promise.resolve(null) : api("/api/v1/media/" + MEDIA_ID + "/info/"),
      api("/api/v1/media/" + MEDIA_ID + "/comments/?can_support_threading=true&permalink_enabled=false"),
    ]), 7000).then(function (res) {
      var info = res && res[0], cm = res && res[1];
      var it = info && info.items && info.items[0];
      if (it && it.caption && it.caption.text) o.caption = it.caption.text;
      var owner = (it && it.user && it.user.username) || (cm && cm.caption && cm.caption.user && cm.caption.user.username);
      var list = (cm && cm.comments) || [];
      o.comments = list.slice(0, 60).map(function (c) {
        return { text: String(c.text || ""), likes: c.comment_like_count || 0, byCreator: !!owner && c.user && c.user.username === owner };
      });
      delete o.fullCaption;
      post(o);
    }).catch(function () { post(o); });
  }
  function unesc(s) {
    try { return JSON.parse('"' + s + '"'); } catch (e) { return s.replace(/\\\\u0026/g, "&").replace(/\\\\\\//g, "/"); }
  }
  function meta(p) {
    var m = document.querySelector('meta[property="' + p + '"]');
    return m && m.content ? m.content : undefined;
  }
  function caption() { return meta("og:description") || meta("og:title") || undefined; }
  // The page embeds its data as JSON in script tags. Pick the video nearest to this Reel's code.
  function fromScripts() {
    var scripts = document.querySelectorAll("script");
    for (var i = 0; i < scripts.length; i++) {
      var t = scripts[i].textContent || "";
      if (t.indexOf("video_versions") < 0 && t.indexOf("video_url") < 0) continue;
      var at = t.indexOf('"code":"' + CODE + '"');
      if (at < 0) at = t.indexOf(CODE);
      var re = /"video_versions":\\[\\{[^\\]]*?"url":"([^"]+)"|"video_url":"([^"]+)"/g, m, best = null, bestGap = Infinity;
      while ((m = re.exec(t))) {
        var gap = at < 0 ? m.index : Math.abs(m.index - at);
        if (gap < bestGap) { bestGap = gap; best = m[1] || m[2]; }
      }
      if (best) return unesc(best);
    }
  }
  function fromVideoTag() {
    var v = document.querySelector("video");
    var src = v && (v.currentSrc || v.src);
    return src && /^https:/.test(src) ? src : undefined;
  }
  // Last resort when logged in: ask the same endpoint the Instagram site uses.
  function askApi() {
    askedApi = true;
    fetch("/api/v1/media/" + MEDIA_ID + "/info/", { headers: { "X-IG-App-ID": "936619743392459" }, credentials: "include" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var it = j && j.items && j.items[0];
        var vs = (it && it.video_versions) || [];
        if (!vs.length) return;
        var small = vs.slice().sort(function (a, b) { return (a.width || 0) * (a.height || 0) - (b.width || 0) * (b.height || 0); })[0];
        send({ videoUrl: small.url, caption: (it.caption && it.caption.text) || caption(), fullCaption: !!(it.caption && it.caption.text) });
      })
      .catch(function () {});
  }
  function tick() {
    if (done) return;
    if (location.pathname.indexOf("/accounts/login") === 0 || location.pathname.indexOf("/challenge") === 0)
      return send({ loginWall: true });
    var url = fromScripts() || meta("og:video") || meta("og:video:secure_url");
    var waited = Date.now() - started;
    if (!url && waited > 4000) url = fromVideoTag();
    if (url) return send({ videoUrl: url, caption: caption() });
    if (!askedApi && waited > 6000 && loggedIn()) askApi();
    if (waited > 20000) return send({ caption: caption() });
    setTimeout(tick, 500);
  }
  tick();
})();
true;`;
}

/** Runs on the login screen. Reports whether a session cookie exists. */
export const IG_LOGIN_WATCH_SCRIPT = `
(function () {
  var last = null;
  setInterval(function () {
    var now = /(^|;\\s*)ds_user_id=\\d+/.test(document.cookie);
    if (now !== last) { last = now; window.ReactNativeWebView.postMessage(JSON.stringify({ loggedIn: now })); }
  }, 1000);
})();
true;`;
