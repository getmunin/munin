import { Link } from '../../i18n-navigation';
import { GuidesSidebar } from '../../_components/guides-sidebar';
import { stripTrailingSlashes } from '@getmunin/types';

export const metadata = {
  title: 'Munin · Chat widget',
  description: 'Drop-in browser chat widget for Munin. Embed snippet, options, identity verification.',
};

export default function WidgetGuide() {
  const host = stripTrailingSlashes(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001');
  return (
    <>
    <GuidesSidebar />
    <main className="docs-main">
    <div className="guide-detail">
      <div className="breadcrumb">
        <Link href="/docs/guides">← All guides</Link>
        <span className="crumb-sep">{' / '}</span>
        <span>Embeds</span>
      </div>
      <header className="docs-hero">
        <div className="eyebrow">Guide · Embeds</div>
        <h1>
          Drop-in <em>chat widget</em>.
        </h1>
        <p className="lede">
          One <code style={{ fontFamily: 'var(--munin-mono)' }}>&lt;script&gt;</code>{' '}
          tag on your site gives visitors a chat launcher that opens a Munin conversation. The
          widget runs inside a Shadow DOM, so your host page&rsquo;s CSS can&rsquo;t bleed in and
          ours can&rsquo;t bleed out.
        </p>
      </header>

      <h2 className="tag-h" id="quick-start">
        Quick start <span className="ct">paste &amp; ship</span>
      </h2>
      <p className="tag-blurb">
        Mint a widget key from Settings → Channels, pick the channel, copy the embed snippet, paste it on
        every page where the launcher should appear.
      </p>
      <div className="curl">
        <div className="curl-h">
          <span>Embed snippet</span>
          <span style={{ color: 'var(--docs-mute)' }}>paste in &lt;body&gt;</span>
        </div>
        <pre>{`<script src="${host}/widget.js"
        data-munin-host="${host}"
        data-widget-key="mn_widget_…"
        data-channel-id="cch_…"
        data-munin-fonts="inherit"
        defer></script>`}</pre>
      </div>

      <h2 className="tag-h" id="required" style={{ marginTop: 56 }}>
        Required attributes
      </h2>
      <dl className="docs-attrs">
        <dt>data-munin-host</dt>
        <dd>
          Origin of your Munin backend. The widget calls the REST API and the realtime WebSocket against
          this host. No trailing slash.
        </dd>
        <dt>data-widget-key</dt>
        <dd>
          Channel-bound API key starting with <code>mn_widget_</code>. Shown once when you create or
          rotate a widget channel. Safe to embed on the public page — the key only authorizes the channel
          it was minted for.
        </dd>
        <dt>data-channel-id</dt>
        <dd>
          The channel the visitor will talk to. Must match the channel the widget key was minted for.
        </dd>
      </dl>

      <h2 className="tag-h" id="options" style={{ marginTop: 56 }}>
        Optional attributes
      </h2>
      <p className="tag-blurb">Add any of these to the script tag to customize the widget.</p>
      <dl className="docs-attrs">
        <dt>data-munin-fonts</dt>
        <dd>
          <code>&quot;bundled&quot;</code> (default) ships subset Geist + JetBrains Mono with the widget
          — adds ~60 KB and matches the dashboard typography; JetBrains Mono is used only for figures
          and code. Set to{' '}
          <code>&quot;inherit&quot;</code> to download no fonts and render every string in whatever
          font-family your page already applies to <code>&lt;body&gt;</code>, so the panel blends into
          your own type stack. Sizes and weights stay as designed either way.
        </dd>
        <dt>data-munin-org-name</dt>
        <dd>Header title shown in the panel. Defaults to <code>&quot;Chat&quot;</code>.</dd>
        <dt>data-munin-eyebrow</dt>
        <dd>Optional small sentence-case label above the welcome greeting, shown as written, e.g. &ldquo;Acme Support&rdquo;. Left out by default; the &ldquo;Powered by Munin&rdquo; credit sits in the panel footer on both screens.</dd>
        <dt>data-munin-theme-color</dt>
        <dd>
          Hex accent color for the send button, focus rings, and the unread badge while the launcher
          keeps its default color. Primary buttons such as the email-save button stay ink, and the
          visitor&rsquo;s own bubbles are ink rather than the accent. Defaults to <code>#0059DE</code>. Text drawn on top
          of it flips between ink and paper automatically, whichever contrasts better. On filled surfaces
          a mid-tone that could only carry ink text is darkened slightly (at most 12%) so it carries paper
          text instead; outlines and focus rings keep the exact color.
        </dd>
        <dt>data-munin-launcher-color</dt>
        <dd>
          Hex fill of the round launcher bubble. Defaults to the widget&rsquo;s near-black chrome tone
          (fixed regardless of light/dark mode), so a brand-colored bubble is an explicit opt-in. The chat
          glyph inside follows with whichever of ink/paper contrasts better. Once it is set, the unread
          badge inverts the bubble&rsquo;s colors (glyph color as its fill, bubble color as the count), so it
          stays visible even when the bubble matches the theme color.
        </dd>
        <dt>data-munin-launcher-icon-color</dt>
        <dd>
          Hex color of the chat glyph inside the launcher, overriding the automatic contrast pick. Use
          it on its own to recolor the glyph while keeping the default bubble.
        </dd>
        <dt>data-munin-header-color</dt>
        <dd>
          Hex fill of the panel&rsquo;s top bar (org name + close button). Defaults to the same near-black
          chrome as the launcher; the text/icon color follows the same automatic contrast pick.
        </dd>
        <dt>data-munin-color-scheme</dt>
        <dd>
          <code>&quot;auto&quot;</code>{' '}
          (default) follows the visitor&rsquo;s OS/browser preference and updates live if they flip
          it; <code>&quot;light&quot;</code> or <code>&quot;dark&quot;</code>{' '}
          pins the panel regardless of their OS setting. The launcher bubble, header bar and voice-call
          screen keep their fixed near-black chrome in every mode unless you set the color attributes
          above &mdash; only the panel body (welcome/chat/composer/cards) inverts.
        </dd>
        <dt>data-munin-locale</dt>
        <dd>
          Pins the interface language. Left off, the widget negotiates from the browser —{' '}
          <code>navigator.language</code>, then each entry of <code>navigator.languages</code> in
          order — and falls back to English. Twenty-one languages ship with the bundle:{' '}
          <code>en</code>, <code>nb</code>, <code>nn</code>, <code>da</code>, <code>sv</code>,{' '}
          <code>fi</code>, <code>is</code>, <code>et</code>, <code>lv</code>, <code>lt</code>,{' '}
          <code>de</code>, <code>fr</code>, <code>es</code>, <code>it</code>, <code>pt</code>,{' '}
          <code>nl</code>, <code>pl</code>, <code>cs</code>, <code>sk</code>, <code>hu</code>,{' '}
          <code>ro</code>. Region subtags are dropped, so <code>&quot;de-AT&quot;</code> resolves to{' '}
          <code>de</code> and <code>&quot;pt-BR&quot;</code> to <code>pt</code>. Norwegian keeps both
          written standards: <code>&quot;no&quot;</code> resolves to Bokmål and{' '}
          <code>&quot;nn&quot;</code> is served Nynorsk. A tag with no translation is ignored silently
          rather than erroring, so the visitor lands on their browser language or English.
        </dd>
        <dt>data-munin-position</dt>
        <dd>
          <code>&quot;bottom-right&quot;</code> (default) or <code>&quot;bottom-left&quot;</code>.
        </dd>
        <dt>data-munin-size</dt>
        <dd>
          Panel size: <code>&quot;compact&quot;</code>, <code>&quot;standard&quot;</code> (default), or{' '}
          <code>&quot;generous&quot;</code>.
        </dd>
        <dt>data-munin-greeting</dt>
        <dd>
          First line on the welcome screen, rendered as one heading in a single weight and color. Set{' '}
          <code>--munin-greeting-emphasis: italic</code> on <code>[data-munin-widget]</code> from your own
          stylesheet to italicize everything after the first sentence.
        </dd>
        <dt>data-munin-show-history</dt>
        <dd>
          Set to <code>&quot;false&quot;</code> to hide the past-conversation list on the welcome screen.
        </dd>
        <dt>data-munin-corners</dt>
        <dd>
          <code>&quot;rounded&quot;</code> (default) or <code>&quot;square&quot;</code>. Rounded gives a
          circular launcher, pill buttons and soft message bubbles; square removes every radius and
          gives a square launcher with the unread badge centered on its corner.
        </dd>
        <dt>data-munin-nudge</dt>
        <dd>
          Opt-in teaser above the closed launcher: a short message with a dismiss button and an inline
          input. Leave the value empty for a localized default. Whatever the visitor types there opens
          the panel and starts a conversation with it. It stays away once the panel has been opened or
          the visitor already has messages, and for seven days after it is dismissed. On phones it
          drops the input and shows just the message, which opens the full-screen chat when tapped,
          and it steps aside once the visitor scrolls on. Up to 280 characters.
        </dd>
        <dt>data-munin-nudge-delay</dt>
        <dd>
          Seconds after page load before the nudge appears, <code>0</code>&ndash;<code>3600</code>.
          Defaults to <code>8</code>.
        </dd>
        <dt>data-munin-nudge-color</dt>
        <dd>
          Hex fill for the nudge&rsquo;s message bubble. Left off, the bubble is a light tint of the
          theme color; either way the text on it flips between ink and paper for contrast.
        </dd>
      </dl>
      <p className="tag-blurb">
        Whichever language wins travels with the conversation when it starts: the agent is asked to
        greet in it, and the runtime&rsquo;s canned messages (opening greeting, handover notice) use
        it when the model is unavailable. Treat it as a hint about the visitor rather than a
        constraint on the reply — the model answers in whatever language they write in.
      </p>

      <h2 className="tag-h" id="identity" style={{ marginTop: 56 }}>
        Identity verification <span className="ct">optional</span>
      </h2>
      <p className="tag-blurb">
        If you want to bind a chat thread to a known user (so they resume their conversation on the next
        visit, even from a different device), compute a server-side HMAC with the channel&rsquo;s
        identity secret and pass it as <code>data-user-hash</code>:
      </p>
      <div className="curl">
        <div className="curl-h">
          <span>Node.js</span>
          <span style={{ color: 'var(--docs-mute)' }}>compute on every request</span>
        </div>
        <pre>{`import crypto from 'node:crypto';
const userHash = crypto
  .createHmac('sha256', process.env.MUNIN_IDENTITY_SECRET)
  .update(externalId)
  .digest('hex');`}</pre>
      </div>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        Then on the script tag:
      </p>
      <div className="curl">
        <div className="curl-h">
          <span>With identity</span>
          <span style={{ color: 'var(--docs-mute)' }}>visitor binds to externalId</span>
        </div>
        <pre>{`<script src="${host}/widget.js"
        data-munin-host="${host}"
        data-widget-key="mn_widget_…"
        data-channel-id="cch_…"
        data-external-id="user_42"
        data-user-hash="<hex digest>"
        defer></script>`}</pre>
      </div>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        Without identity, the widget identifies the visitor by a UUID kept in <code>localStorage</code>{' '}
        (with a cookie fallback) — refreshes resume the same thread, but a different browser starts fresh.
      </p>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        Both <code>localStorage</code> and the fallback cookie are scoped to the exact host by default, so a
        conversation started on <code>www.example.com</code> does <em>not</em> carry over to{' '}
        <code>app.example.com</code>. To share one thread across sibling subdomains, set{' '}
        <code>data-munin-cookie-domain=&quot;.example.com&quot;</code>{' '}
        on every page&rsquo;s embed — the session and visitor cookies are then written with that{' '}
        <code>Domain</code>{' '}
        and the anonymous thread is claimed when the visitor signs in on the app. The value must be
        a suffix of the page&rsquo;s host, or it&rsquo;s ignored.
      </p>

      <h3 className="tag-h" id="identify-after-load" style={{ marginTop: 32 }}>
        Identify after script load (SPAs)
      </h3>
      <p className="tag-blurb">
        If sign-in happens <em>after</em> the widget loads — typical for single-page apps where login is a
        route change, not a full reload — call <code>window.mn.widget.identify(externalId, userHash)</code>{' '}
        once the user is known. The widget POSTs to <code>/v1/widget/identify</code>, reconnects its WebSocket
        under the new identity, and the backend migrates the current chat: the anonymous end-user becomes
        the verified one, the contact&rsquo;s <code>externalId</code> is updated, and the conversation
        history stays put.
      </p>
      <div className="curl">
        <div className="curl-h">
          <span>Browser</span>
          <span style={{ color: 'var(--docs-mute)' }}>after the user signs in</span>
        </div>
        <pre>{`// userHash is the same server-signed HMAC as data-user-hash above —
// compute it once the externalId is known and hand it to the widget.
const go = () => window.mn.widget.identify(externalId, userHash);

window.mn?.widget?.ready
  ? go()
  : document.addEventListener('munin:widget-ready', go, { once: true });`}</pre>
      </div>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        The widget installs its namespace when it mounts and fires{' '}
        <code>munin:widget-ready</code>, so gate on <code>window.mn.widget.ready</code> or that event
        rather than polling. The analytics tracker has its own{' '}
        <code>window.mn.analytics.identify()</code> with a different hash and a different secret — the
        two never share a call. Idempotent — calling it twice with the
        same <code>externalId</code> is a no-op. Calling it with a
        different <code>externalId</code>{' '}
        than the session already belongs to starts a fresh chat for the new user rather than
        reusing the old one.
      </p>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        A session a signed-in user has used stays theirs: Munin refuses to show, list, stream or
        extend it for an anonymous visitor or a different user. When sign-out is a route change,
        call <code>window.mn.widget.logout()</code> so the next person at that browser starts with an
        empty chat; after a full reload without <code>data-external-id</code> the widget does this
        on its own.
      </p>

      <h2 className="tag-h" id="programmatic" style={{ marginTop: 56 }}>
        Programmatic open/close
      </h2>
      <p className="tag-blurb">
        Once the deferred script has executed, <code>window.mn.widget</code> exposes{' '}
        <code>open()</code>, <code>close()</code>, <code>toggle()</code>, and{' '}
        <code>isOpen()</code>{' '}
        so you can drive the panel from your own nav, a &ldquo;Chat with us&rdquo; link, or a
        proactive prompt on a timer — instead of relying on the launcher bubble alone.
      </p>
      <div className="curl">
        <div className="curl-h">
          <span>Browser</span>
          <span style={{ color: 'var(--docs-mute)' }}>anywhere after the script tag runs</span>
        </div>
        <pre>{`document.getElementById('chat-with-us').addEventListener('click', () => {
  window.mn.widget.toggle();
});`}</pre>
      </div>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        The script tag has <code>defer</code>, so <code>window.mn.widget</code>{' '}
        isn&rsquo;t installed until the page has parsed — safe to call from a click handler, not safe
        to call synchronously from an inline <code>&lt;script&gt;</code>{' '}
        placed above the widget tag. It&rsquo;s a single global: on a page with two widget embeds it
        stays bound to whichever mounted first, and the second logs a console warning rather than
        silently stealing it.
      </p>

      <h3 className="tag-h" id="call" style={{ marginTop: 32 }}>
        Start a voice call from your page
      </h3>
      <p className="tag-blurb">
        If the widget channel has a voice channel linked, a button on your own page can put the visitor
        straight into a call. Add <code>data-munin-call</code> to any element and no script is needed.
        A click opens the panel and starts the call.
      </p>
      <div className="curl">
        <div className="curl-h">
          <span>HTML</span>
          <span style={{ color: 'var(--docs-mute)' }}>anywhere on the page</span>
        </div>
        <pre>{`<button type="button" data-munin-call>Talk to us</button>`}</pre>
      </div>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        For more control, call <code>window.mn.widget.call()</code> yourself. It resolves to{' '}
        <code>{'{ started: true }'}</code> once the call is connecting, or to{' '}
        <code>{'{ started: false, reason }'}</code> when it can&rsquo;t start, for example when no voice
        channel is linked or the visitor denies microphone access. Use that result to fall back to a
        phone number. <code>window.mn.widget.endCall()</code> hangs up.
      </p>
      <div className="curl">
        <div className="curl-h">
          <span>Browser</span>
          <span style={{ color: 'var(--docs-mute)' }}>from a click handler</span>
        </div>
        <pre>{`document.getElementById('call-us').addEventListener('click', async () => {
  const result = await window.mn.widget.call();
  if (!result.started) showPhoneNumberInstead();
});`}</pre>
      </div>
      <p className="tag-blurb" style={{ marginTop: 16 }}>
        The call joins the visitor&rsquo;s current conversation, or starts one if there is none, so the
        transcript lands in the same thread as any earlier chat. Start it from a click, because the
        browser asks for microphone permission as the call connects.
      </p>

      <h2 className="tag-h" id="visitor" style={{ marginTop: 56 }}>
        Visitor profile
      </h2>
      <p className="tag-blurb">
        Pre-populate the visitor&rsquo;s name, email, and arbitrary metadata so they show up immediately
        on the contact row. Useful for logged-in customers.
      </p>
      <dl className="docs-attrs">
        <dt>data-munin-visitor-name</dt>
        <dd>Display name, max 120 chars.</dd>
        <dt>data-munin-visitor-email</dt>
        <dd>Email address. Validated client-side; re-validated by the server on every request.</dd>
        <dt>data-munin-visitor-meta</dt>
        <dd>
          Flat JSON object of string/number/boolean key-values, max 4 KB, e.g.{' '}
          <code>{`'{"plan":"pro","accountId":"acc_42"}'`}</code>. Lands on{' '}
          <code>conv_contacts.metadata</code>.
        </dd>
        <dt>data-munin-meta-&lt;key&gt;</dt>
        <dd>
          Sugar form of the above — every <code>data-munin-meta-*</code> attribute becomes a metadata
          key. <code>data-munin-meta-plan=&quot;pro&quot;</code> ≡ <code>{`{"plan":"pro"}`}</code>.
        </dd>
      </dl>

      <h2 className="tag-h" id="behavior" style={{ marginTop: 56 }}>
        What it does
      </h2>
      <dl className="docs-attrs">
        <dt>Welcome screen</dt>
        <dd>
          Shown on launcher open: greeting, &ldquo;Start a conversation&rdquo; CTA, and the
          visitor&rsquo;s past conversations. Identity-verified visitors see every thread bound to their{' '}
          <code>externalId</code>; anonymous visitors see only threads from session-IDs remembered locally.
        </dd>
        <dt>AI greeting</dt>
        <dd>
          When the visitor clicks &ldquo;Start a conversation&rdquo;, the widget creates the thread
          server-side and the AI runner generates an opening turn from the system prompt. The visitor
          sees the three-dot indicator while the LLM is working, then the greeting lands as a real{' '}
          <code>agent</code> message stored in the conversation.
        </dd>
        <dt>Email capture</dt>
        <dd>
          After the first agent turn, an inline card prompts the visitor to share their email so the
          operator can follow up if the visitor closes the tab. Submitted via{' '}
          <code>PATCH /v1/widget/visitor</code>, persisted on both <code>conv_contacts</code> and{' '}
          <code>end_users</code>.
        </dd>
        <dt>Typing indicator</dt>
        <dd>
          The runner emits realtime <code>typing</code>{' '}
          events while it&rsquo;s generating, with a 3-second keepalive so the indicator stays alive
          through long replies. Server auto-clears after 5 seconds of silence; widget auto-clears
          locally after 5 seconds as a fallback.
        </dd>
        <dt>Handover to a human</dt>
        <dd>
          When an operator takes the conversation (manual claim or agent-requested escalation), the
          widget&rsquo;s chat subtitle flips from &ldquo;Munin AI · instant&rdquo; to the operator&rsquo;s
          name, and subsequent agent bubbles are tagged <code>human</code> instead of <code>AI</code>.
        </dd>
      </dl>

      <h2 className="tag-h" id="security" style={{ marginTop: 56 }}>
        Security
      </h2>
      <dl className="docs-attrs">
        <dt>Origin allowlist</dt>
        <dd>
          Each widget channel has an <code>originAllowlist</code>. The widget&rsquo;s requests carry an{' '}
          <code>Origin</code> header; the server rejects requests from any origin not on the list. No
          allowlist = allow all origins (useful for staging). Set it before going to production.
        </dd>
        <dt>Identity verification</dt>
        <dd>
          The HMAC pairs an <code>externalId</code>{' '}
          to a digest signed with the channel&rsquo;s identity secret. Without this, a visitor
          can&rsquo;t claim someone else&rsquo;s identity — they get an anonymous session bound to
          their local sessionId.
        </dd>
        <dt>Require verified identity</dt>
        <dd>
          Toggle on the channel config to reject anonymous traffic entirely. Useful for in-app embeds
          where every visitor is signed in.
        </dd>
        <dt>Shadow DOM</dt>
        <dd>
          The widget tree lives in an open shadow root. Host-page CSS doesn&rsquo;t reach in, and the
          widget&rsquo;s styles don&rsquo;t reach out. Custom fonts are registered at the document level
          so they cross the shadow boundary cleanly.
        </dd>
      </dl>
    </div>
    </main>
    </>
  );
}
